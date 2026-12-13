import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { builderDocumentSchema } from '@/lib/builder/types';
import { optimizeDeploymentAsset } from '@/lib/deploy/optimize';
import {
  computeDeploymentManifestDiff,
  selectRetentionDeletionCandidates,
  type DeploymentFileEntry,
  type DeploymentManifestDiff,
} from '@/lib/deploy/version-diff';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { normalizeRelativeFilePath, validateProjectFile } from '@/lib/files/validation';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import {
  decodeFirestoreBlobDoc,
  deleteDeploymentBlobs,
  getDeploymentBlob,
  getProjectBlob,
  putDeploymentBlobs,
  resolveStorageBackend,
  type BlobBucket,
  type BlobDb,
  type BlobStorageBackend,
} from '@/lib/firebase/blob-store';
import { recordActivity, recordNotification } from '@/lib/firebase/activity';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  assertProjectStillMutableForStorage,
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  BuildJobCancelledError,
  enqueueBuildJob,
  failOrRetryBuildJob,
  requestCancelBuildJob,
  runIsolatedStaticBuildValidation,
  transitionBuildJobState,
  type BuildQueueDb,
} from '@/lib/jobs/build-queue';
import { buildPublicSiteUrl } from '@/lib/security/origin-isolation';
import { createS3BucketFromConfig } from '@/lib/storage/s3-blob-bucket';
import {
  deploymentDocSchema,
  type BuildJobDoc,
  type DeploymentDoc,
  type FileDoc,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

function requireFirestoreDb() {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }
  return db;
}

async function requireDeployInfra(): Promise<{
  db: ReturnType<typeof requireFirestoreDb>;
  blobDb: BlobDb;
  bucket: BlobBucket | null;
  mode: BlobStorageBackend;
}> {
  const db = requireFirestoreDb();
  const storage = getAdminStorage();
  const serverEnv = getServerEnv();
  const bucketName =
    serverEnv.FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const s3Bucket = createS3BucketFromConfig(serverEnv);
  const resolved = await resolveStorageBackend(storage, bucketName, s3Bucket);
  return {
    db,
    blobDb: db as unknown as BlobDb,
    bucket: resolved.bucket,
    mode: resolved.mode,
  };
}

function logEntry(level: 'info' | 'warn' | 'error', message: string) {
  return {
    ts: new Date().toISOString(),
    level,
    message,
  };
}

export interface EnrichedDeployment extends DeploymentDoc {
  projectName: string;
  projectSlug: string;
  liveUrl: string;
}

interface PipelineExecutionContext {
  db: ReturnType<typeof requireFirestoreDb>;
  blobDb: BlobDb;
  bucket: BlobBucket | null;
  mode: BlobStorageBackend;
  user: UserDoc;
  project: ProjectDoc;
  initialDoc: DeploymentDoc;
  jobId: string;
  workerId: string;
  lease: { assertActive: () => void };
  allowRetryOnFailure?: boolean;
}

async function executeTrackedDeploymentPipeline(
  ctx: PipelineExecutionContext,
): Promise<EnrichedDeployment> {
  const { db, blobDb, bucket, mode, user, project, jobId, workerId, lease } = ctx;
  const txDb = db as unknown as ProjectTransactionDb;
  const queueDb = db as unknown as BuildQueueDb;
  const deploymentId = ctx.initialDoc.id;
  const version = ctx.initialDoc.version;
  const storagePrefix = ctx.initialDoc.storagePrefix;
  const startTime = Date.now();
  const logs = [...ctx.initialDoc.logs];
  let currentDoc: DeploymentDoc = {
    ...ctx.initialDoc,
    jobId,
    jobState: 'PROCESSING',
  };
  const depRef = db.collection('deployments').doc(deploymentId);

  const advanceJobState = async (
    nextState: 'PROCESSING' | 'BUILDING' | 'VALIDATING' | 'DEPLOYING' | 'PUBLISHED',
    message: string,
  ) => {
    await transitionBuildJobState(queueDb, {
      jobId,
      workerId,
      nextState,
      message,
    });
  };

  try {
    await db
      .collection('build_jobs')
      .doc(jobId)
      .set(
        {
          state: 'PROCESSING',
          workerId,
          leaseExpiresAt: new Date(Date.now() + 60_000).toISOString(),
          startedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );

    // Stage 1: Building & Collecting files (revalidating lifecycle fence)
    logs.push(logEntry('info', 'Collecting project source files from workspace...'));
    await advanceJobState('BUILDING', 'Collecting and optimizing workspace source files...');
    currentDoc = { ...currentDoc, status: 'building', jobState: 'BUILDING', logs: [...logs] };
    await runProjectMutationTransaction({
      db: txDb,
      projectId: project.id,
      uid: user.uid,
      action: 'deployed',
      missingAsConflict: true,
      createError: (message, status) => new ProjectRepositoryError(message, status),
      mutate: async ({ tx }) => {
        tx.set(
          txDb.collection('deployments').doc(deploymentId),
          { status: 'building', jobState: 'BUILDING', logs: currentDoc.logs },
          { merge: true },
        );
      },
    });

    let filesSnap = await db.collection('projects').doc(project.id).collection('files').get();

    // Auto-compile builderState if user hasn't explicitly exported yet
    if (filesSnap.empty && project.builderState) {
      const parsedBuilder = builderDocumentSchema.safeParse(project.builderState);
      if (parsedBuilder.success) {
        logs.push(logEntry('info', 'Compiling visual builder draft into static HTML/CSS...'));
        const compiled = compileBuilderToFiles(parsedBuilder.data);
        await uploadProjectFiles(
          project.id,
          user,
          compiled.map((f) => ({
            relativePath: f.relativePath,
            buffer: Buffer.from(f.content, 'utf-8'),
          })),
        );
        filesSnap = await db.collection('projects').doc(project.id).collection('files').get();
      }
    }

    if (filesSnap.empty) {
      throw new Error(
        'No deployable files found. Upload files in the Files tab or export from the Visual Builder first.',
      );
    }

    const sourceFiles = filesSnap.docs.map((d) => d.data() as FileDoc);
    const hasIndex = sourceFiles.some((f) => f.path.toLowerCase() === 'index.html');
    if (!hasIndex) {
      throw new Error(
        'Missing required root index.html entry file. Upload or export an index.html file before deploying.',
      );
    }

    // Download & Optimize assets
    const optimizedBundle: Array<{
      path: string;
      contentType: string;
      buffer: Buffer;
    }> = [];
    let totalSavedBytes = 0;

    for (const fileDoc of sourceFiles) {
      const loaded = await getProjectBlob({
        db: blobDb,
        bucket,
        projectId: project.id,
        storagePath: fileDoc.storagePath,
        preferredBackend: fileDoc.storageBackend,
      });
      if (!loaded) {
        throw new Error(`Missing source file content for "${fileDoc.path}".`);
      }
      const rawBuffer = loaded.content;
      const opt = optimizeDeploymentAsset(fileDoc.path, rawBuffer);
      totalSavedBytes += opt.savedBytes;
      optimizedBundle.push({
        path: fileDoc.path,
        contentType: fileDoc.contentType,
        buffer: opt.buffer,
      });
    }

    // Isolated temporary workspace static bundle validation
    await advanceJobState(
      'VALIDATING',
      'Validating bundle integrity in isolated temporary workspace...',
    );
    await runIsolatedStaticBuildValidation(
      optimizedBundle.map((item) => ({ path: item.path, buffer: item.buffer })),
    );

    logs.push(
      logEntry(
        'info',
        `Validated & optimized ${optimizedBundle.length} file(s) (saved ${totalSavedBytes} bytes).`,
      ),
    );

    // Stage 2: Uploading snapshot (S3/MinIO, GCS, or Firestore fallback store)
    logs.push(
      logEntry(
        'info',
        mode === 'firestore'
          ? `Publishing versioned snapshot ${storagePrefix}/ to Firestore fallback store...`
          : `Uploading versioned snapshot (${mode}) to ${storagePrefix}/...`,
      ),
    );
    await advanceJobState('DEPLOYING', `Uploading immutable snapshot to ${storagePrefix}/...`);
    currentDoc = { ...currentDoc, status: 'uploading', jobState: 'DEPLOYING', logs: [...logs] };
    await runProjectMutationTransaction({
      db: txDb,
      projectId: project.id,
      uid: user.uid,
      action: 'deployed',
      missingAsConflict: true,
      createError: (message, status) => new ProjectRepositoryError(message, status),
      mutate: async ({ tx }) => {
        tx.set(
          txDb.collection('deployments').doc(deploymentId),
          { status: 'uploading', jobState: 'DEPLOYING', logs: currentDoc.logs },
          { merge: true },
        );
      },
    });

    lease.assertActive();
    await assertProjectStillMutableForStorage({
      db: txDb,
      projectId: project.id,
      uid: user.uid,
      action: 'deployed',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    });

    const totalBytes = optimizedBundle.reduce((sum, item) => sum + item.buffer.byteLength, 0);
    const storedDeployment = await putDeploymentBlobs({
      db: blobDb,
      bucket,
      deploymentId,
      projectId: project.id,
      files: optimizedBundle.map((item) => ({
        storagePath: `${storagePrefix}/${item.path}`,
        relativePath: item.path,
        content: item.buffer,
        contentType: item.contentType,
      })),
    });

    // Stage 3: Flip active pointer atomically while verifying deletion did not start
    const finishedAt = new Date().toISOString();
    const buildDurationMs = Math.max(1, Date.now() - startTime);
    logs.push(
      logEntry(
        'info',
        `Deployment v${version} is LIVE at /s/${project.slug} (${storedDeployment.storageBackend}) in ${(buildDurationMs / 1000).toFixed(2)}s.`,
      ),
    );

    currentDoc = deploymentDocSchema.parse({
      ...currentDoc,
      status: 'live',
      jobId,
      jobState: 'PUBLISHED',
      storageBackend: storedDeployment.storageBackend,
      fileCount: optimizedBundle.length,
      totalBytes,
      buildDurationMs,
      logs,
      isActive: true,
      finishedAt,
    });

    await advanceJobState('PUBLISHED', `Deployment v${version} published live.`);

    await runProjectMutationTransaction({
      db: txDb,
      projectId: project.id,
      uid: user.uid,
      action: 'deployed',
      missingAsConflict: true,
      createError: (message, status) => new ProjectRepositoryError(message, status),
      mutate: async ({ tx, projectRef }) => {
        const depsQuery = txDb.collection('deployments').where('projectId', '==', project.id);
        const existingDepsSnap = await tx.get(depsQuery);

        for (const doc of existingDepsSnap.docs) {
          const data = doc.data() as Partial<DeploymentDoc>;
          if (doc.id !== deploymentId && data.isActive) {
            tx.set(doc.ref, { isActive: false, status: 'superseded' }, { merge: true });
          }
        }

        tx.set(txDb.collection('deployments').doc(deploymentId), currentDoc);
        tx.set(
          projectRef,
          {
            activeDeploymentId: deploymentId,
            latestDeploymentId: deploymentId,
            status: 'live',
            liveUrl: `/s/${project.slug}`,
            publishedAt: finishedAt,
            updatedAt: finishedAt,
          },
          { merge: true },
        );
      },
    });

    await Promise.all([
      recordNotification({
        userId: user.uid,
        type: 'deploy_live',
        title: `${project.name} v${version} is live`,
        message: `Deployed ${optimizedBundle.length} file(s) to /s/${project.slug} in ${(buildDurationMs / 1000).toFixed(2)}s.`,
        href: `/dashboard/deployments/${deploymentId}`,
      }),
      recordActivity({
        userId: user.uid,
        action: 'deployment.live',
        resourceType: 'deployment',
        resourceName: `${project.name} (v${version})`,
        details: `Live at /s/${project.slug}`,
      }),
    ]);

    return {
      ...currentDoc,
      projectName: project.name,
      projectSlug: project.slug,
      liveUrl: buildPublicSiteUrl(project.slug),
    };
  } catch (err: unknown) {
    const isDeletingConflict = err instanceof ProjectRepositoryError && err.status === 409;

    if (isDeletingConflict) {
      if (bucket) {
        await bucket.deleteFiles({ prefix: `${storagePrefix}/` }).catch(() => undefined);
      }
      await deleteDeploymentBlobs(blobDb, deploymentId).catch(() => undefined);
      await depRef.delete().catch(() => undefined);
      throw err;
    }

    if (err instanceof BuildJobCancelledError) {
      const finishedAt = new Date().toISOString();
      if (bucket) {
        await bucket.deleteFiles({ prefix: `${storagePrefix}/` }).catch(() => undefined);
      }
      await deleteDeploymentBlobs(blobDb, deploymentId).catch(() => undefined);
      currentDoc = deploymentDocSchema.parse({
        ...currentDoc,
        status: 'cancelled',
        jobState: 'CANCELLED',
        errorMessage: err.message,
        buildDurationMs: Math.max(1, Date.now() - startTime),
        logs: [...logs, logEntry('warn', err.message)],
        isActive: false,
        finishedAt,
      });
      await depRef.set(currentDoc, { merge: true }).catch(() => undefined);
      return {
        ...currentDoc,
        projectName: project.name,
        projectSlug: project.slug,
        liveUrl: buildPublicSiteUrl(project.slug),
      };
    }

    const message = err instanceof Error ? err.message : 'Deployment failed unexpectedly.';
    const finishedAt = new Date().toISOString();
    const buildDurationMs = Math.max(1, Date.now() - startTime);
    logs.push(logEntry('error', message));

    const failureState = await failOrRetryBuildJob(queueDb, {
      jobId,
      workerId,
      errorMessage: message,
      retryable: Boolean(ctx.allowRetryOnFailure),
    }).catch(() => ({ requeued: false, deadLettered: false }));

    currentDoc = deploymentDocSchema.parse({
      ...currentDoc,
      status: failureState.requeued ? 'queued' : 'failed',
      jobId,
      jobState: failureState.requeued ? 'QUEUED' : 'FAILED',
      errorMessage: message,
      buildDurationMs,
      logs,
      isActive: false,
      finishedAt: failureState.requeued ? null : finishedAt,
    });

    const abortedByDeletion = await db.runTransaction(async (tx) => {
      const pRef = db.collection('projects').doc(project.id);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists || (pSnap.data() as Partial<ProjectDoc>).status === 'deleting') {
        tx.delete(depRef);
        return true;
      }
      const pData = pSnap.data() as Partial<ProjectDoc>;
      tx.set(depRef, currentDoc);
      tx.set(
        pRef,
        {
          // Preserve any previously live website status on failed new build
          status: pData.activeDeploymentId ? 'live' : failureState.requeued ? 'building' : 'failed',
          updatedAt: finishedAt,
        },
        { merge: true },
      );
      return false;
    });

    if (abortedByDeletion) {
      if (bucket) {
        await bucket.deleteFiles({ prefix: `${storagePrefix}/` }).catch(() => undefined);
      }
      await deleteDeploymentBlobs(blobDb, deploymentId).catch(() => undefined);
      throw new ProjectRepositoryError(
        'Project deletion is pending and cannot be deployed. Retry deletion instead.',
        409,
      );
    }

    if (bucket) {
      await bucket.deleteFiles({ prefix: `${storagePrefix}/` }).catch(() => undefined);
    }
    await deleteDeploymentBlobs(blobDb, deploymentId).catch(() => undefined);

    if (!failureState.requeued) {
      await Promise.all([
        recordNotification({
          userId: user.uid,
          type: 'deploy_failed',
          title: `${project.name} v${version} failed`,
          message,
          href: `/dashboard/deployments/${deploymentId}`,
        }),
        recordActivity({
          userId: user.uid,
          action: 'deployment.failed',
          resourceType: 'deployment',
          resourceName: `${project.name} (v${version})`,
          details: message,
        }),
      ]);
    }

    return {
      ...currentDoc,
      projectName: project.name,
      projectSlug: project.slug,
      liveUrl: buildPublicSiteUrl(project.slug),
    };
  }
}

/**
 * Executes a full project deployment:
 * queued -> processing -> building -> validating -> deploying -> published/failed/cancelled.
 */
export async function deployProject(
  user: UserDoc,
  input: { projectId: string; commitMessage?: string; async?: boolean; idempotencyKey?: string },
): Promise<EnrichedDeployment> {
  const { db, blobDb, bucket, mode } = await requireDeployInfra();
  const txDb = db as unknown as ProjectTransactionDb;
  const queueDb = db as unknown as BuildQueueDb;

  const enqueueOnly = Boolean(input.async && process.env.CLOUDNEST_EXTERNAL_WORKER_ONLY === 'true');

  const createQueuedRecords = async () => {
    const createdAt = new Date().toISOString();
    const deploymentId = `dep_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

    const { project, version, initialDoc } = await runProjectMutationTransaction({
      db: txDb,
      projectId: input.projectId,
      uid: user.uid,
      action: 'deployed',
      createError: (message, status) => new ProjectRepositoryError(message, status),
      mutate: async ({ tx, projectRef, project: rawProject }) => {
        const typedProject = rawProject as unknown as ProjectDoc;
        const depsQuery = txDb.collection('deployments').where('projectId', '==', typedProject.id);
        const existingDepsSnap = await tx.get(depsQuery);
        const maxVersion = existingDepsSnap.docs.reduce(
          (max, d) => Math.max(max, (d.data() as { version?: number }).version ?? 0),
          0,
        );
        const nextVersion = maxVersion + 1;
        const nextPrefix = `sites/${typedProject.slug}/v${nextVersion}`;
        const nextLogs = [
          logEntry(
            'info',
            `Queued deployment v${nextVersion} for "${typedProject.name}" (${typedProject.slug}).`,
          ),
        ];

        const queuedDoc = deploymentDocSchema.parse({
          id: deploymentId,
          projectId: typedProject.id,
          ownerId: user.uid,
          version: nextVersion,
          sourceType: typedProject.sourceType,
          commitSha: null,
          commitMessage: input.commitMessage?.trim() || `Publish v${nextVersion}`,
          status: 'queued',
          jobId: null,
          jobState: 'QUEUED',
          storagePrefix: nextPrefix,
          entryFile: 'index.html',
          fileCount: 0,
          totalBytes: 0,
          buildDurationMs: null,
          logs: nextLogs,
          errorMessage: null,
          isActive: false,
          createdAt,
          finishedAt: null,
        });

        const depRef = txDb.collection('deployments').doc(deploymentId);
        tx.set(depRef, queuedDoc);
        tx.set(
          projectRef,
          {
            status: typedProject.activeDeploymentId ? typedProject.status : 'building',
            latestDeploymentId: deploymentId,
            updatedAt: createdAt,
          },
          { merge: true },
        );

        return {
          project: typedProject,
          version: nextVersion,
          initialDoc: queuedDoc,
        };
      },
    });

    const { job, deduplicated } = await enqueueBuildJob(queueDb, {
      type: 'deploy',
      projectId: project.id,
      deploymentId,
      ownerId: user.uid,
      idempotencyKey: input.idempotencyKey,
      payload: {
        commitMessage: initialDoc.commitMessage,
        version,
      },
    });

    if (!deduplicated) {
      await db
        .collection('deployments')
        .doc(deploymentId)
        .set({ jobId: job.id, jobState: 'QUEUED' }, { merge: true });
      return {
        deduplicated: false,
        project,
        jobId: job.id,
        doc: { ...initialDoc, jobId: job.id, jobState: 'QUEUED' as const },
      };
    }

    if (job.deploymentId && job.deploymentId !== deploymentId) {
      await db
        .collection('deployments')
        .doc(deploymentId)
        .delete()
        .catch(() => undefined);
      const existingDep = await getDeploymentForOwner(job.deploymentId, user.uid);
      return { deduplicated: true, existingDep, project, jobId: job.id };
    }

    return {
      deduplicated: false,
      project,
      jobId: job.id,
      doc: { ...initialDoc, jobId: job.id, jobState: 'QUEUED' as const },
    };
  };

  if (enqueueOnly) {
    const queued = await createQueuedRecords();
    if (queued.deduplicated && queued.existingDep) {
      return queued.existingDep;
    }
    return {
      ...queued.doc!,
      projectName: queued.project.name,
      projectSlug: queued.project.slug,
      liveUrl: buildPublicSiteUrl(queued.project.slug),
    };
  }

  const execution = (onQueued?: (dep: EnrichedDeployment) => void): Promise<EnrichedDeployment> =>
    withProjectMutationLease(
      {
        db: txDb,
        projectId: input.projectId,
        uid: user.uid,
        action: 'deployed',
        createError: (message, status) => new ProjectRepositoryError(message, status),
      },
      async (lease) => {
        const queued = await createQueuedRecords();
        if (queued.deduplicated && queued.existingDep) {
          onQueued?.(queued.existingDep);
          return queued.existingDep;
        }

        const enrichedQueued: EnrichedDeployment = {
          ...queued.doc!,
          projectName: queued.project.name,
          projectSlug: queued.project.slug,
          liveUrl: buildPublicSiteUrl(queued.project.slug),
        };
        onQueued?.(enrichedQueued);

        return executeTrackedDeploymentPipeline({
          db,
          blobDb,
          bucket,
          mode,
          user,
          project: queued.project,
          initialDoc: queued.doc!,
          jobId: queued.jobId,
          workerId: `web-runner:${queued.doc!.id}`,
          lease,
          allowRetryOnFailure: false,
        });
      },
    );

  if (!input.async) {
    return execution();
  }

  return new Promise<EnrichedDeployment>((resolve, reject) => {
    let settled = false;
    const bgPromise = execution((queuedDep) => {
      if (!settled) {
        settled = true;
        resolve(queuedDep);
      }
    });
    bgPromise.catch((err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

/**
 * Executes a claimed queued deployment job on behalf of @cloudnest/worker.
 * Runs the full build, isolated sandbox validation, snapshot upload, and live promotion.
 */
export async function runClaimedBuildJobInWorker(
  job: BuildJobDoc,
  workerId: string,
): Promise<EnrichedDeployment | null> {
  if (!job.deploymentId) {
    return null;
  }

  const { db, blobDb, bucket, mode } = await requireDeployInfra();
  const txDb = db as unknown as ProjectTransactionDb;
  const [userSnap, projectSnap, depSnap] = await Promise.all([
    db.collection('users').doc(job.ownerId).get(),
    db.collection('projects').doc(job.projectId).get(),
    db.collection('deployments').doc(job.deploymentId).get(),
  ]);

  if (!userSnap.exists || !projectSnap.exists || !depSnap.exists) {
    throw new ProjectRepositoryError(
      'Deployment job references missing owner, project, or deployment.',
      404,
    );
  }

  const user = userSnap.data() as UserDoc;
  const project = projectSnap.data() as ProjectDoc;
  const initialDoc = deploymentDocSchema.parse(depSnap.data());

  return withProjectMutationLease(
    {
      db: txDb,
      projectId: project.id,
      uid: user.uid,
      action: 'deployed',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) =>
      executeTrackedDeploymentPipeline({
        db,
        blobDb,
        bucket,
        mode,
        user,
        project,
        initialDoc,
        jobId: job.id,
        workerId,
        lease,
        allowRetryOnFailure: true,
      }),
  );
}

export async function cancelDeploymentForOwner(
  deploymentId: string,
  uid: string,
): Promise<EnrichedDeployment> {
  const db = requireFirestoreDb();
  const existing = await getDeploymentForOwner(deploymentId, uid);
  const queueDb = db as unknown as BuildQueueDb;

  await requestCancelBuildJob(queueDb, {
    jobId: existing.jobId ?? undefined,
    deploymentId,
    ownerId: uid,
  }).catch(async () => {
    const now = new Date().toISOString();
    if (
      existing.status === 'queued' ||
      existing.status === 'building' ||
      existing.status === 'uploading'
    ) {
      await db.collection('deployments').doc(deploymentId).set(
        {
          status: 'cancelled',
          jobState: 'CANCELLED',
          isActive: false,
          finishedAt: now,
        },
        { merge: true },
      );
    }
  });

  return getDeploymentForOwner(deploymentId, uid);
}

export async function listUserDeployments(
  uid: string,
  projectId?: string,
): Promise<EnrichedDeployment[]> {
  const db = requireFirestoreDb();
  const [projectsSnap, depsSnap] = await Promise.all([
    db.collection('projects').where('ownerId', '==', uid).get(),
    projectId
      ? db.collection('deployments').where('projectId', '==', projectId).get()
      : db.collection('deployments').where('ownerId', '==', uid).get(),
  ]);

  const projectMap = new Map<string, ProjectDoc>();
  for (const doc of projectsSnap.docs) {
    projectMap.set(doc.id, doc.data() as ProjectDoc);
  }

  return depsSnap.docs
    .map((doc) => {
      const dep = deploymentDocSchema.parse(doc.data());
      if (dep.ownerId !== uid) return null;
      const proj = projectMap.get(dep.projectId);
      return {
        ...dep,
        projectName: proj?.name ?? 'CloudNest Site',
        projectSlug: proj?.slug ?? dep.projectId,
        liveUrl: buildPublicSiteUrl(proj?.slug ?? dep.projectId),
      };
    })
    .filter((item): item is EnrichedDeployment => item !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getDeploymentForOwner(
  deploymentId: string,
  uid: string,
): Promise<EnrichedDeployment> {
  const db = requireFirestoreDb();
  const snap = await db.collection('deployments').doc(deploymentId).get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Deployment not found.', 404);
  }
  const dep = deploymentDocSchema.parse(snap.data());
  if (dep.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  const projSnap = await db.collection('projects').doc(dep.projectId).get();
  const proj = projSnap.exists ? (projSnap.data() as ProjectDoc) : null;

  return {
    ...dep,
    projectName: proj?.name ?? 'CloudNest Site',
    projectSlug: proj?.slug ?? dep.projectId,
    liveUrl: buildPublicSiteUrl(proj?.slug ?? dep.projectId),
  };
}

export async function rollbackToDeployment(
  deploymentId: string,
  uid: string,
): Promise<EnrichedDeployment> {
  const db = requireFirestoreDb();
  const txDb = db as unknown as ProjectTransactionDb;
  const targetSnap = await db.collection('deployments').doc(deploymentId).get();
  if (!targetSnap.exists) {
    throw new ProjectRepositoryError('Deployment not found.', 404);
  }

  const initialTarget = deploymentDocSchema.parse(targetSnap.data());
  if (initialTarget.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  return runProjectMutationTransaction({
    db: txDb,
    projectId: initialTarget.projectId,
    uid,
    action: 'rolled back',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, projectRef, project }) => {
      const typedProject = project as unknown as ProjectDoc;
      const targetRef = txDb.collection('deployments').doc(deploymentId);
      const siblingsQuery = txDb
        .collection('deployments')
        .where('projectId', '==', initialTarget.projectId);

      const [latestTargetSnap, siblingsSnap] = await Promise.all([
        tx.get(targetRef),
        tx.get(siblingsQuery),
      ]);
      if (!latestTargetSnap.exists) {
        throw new ProjectRepositoryError('Deployment not found.', 404);
      }

      const target = deploymentDocSchema.parse(latestTargetSnap.data());
      if (
        target.status === 'failed' ||
        target.status === 'queued' ||
        target.status === 'building'
      ) {
        throw new ProjectRepositoryError(
          'Cannot rollback to a failed or incomplete deployment.',
          400,
        );
      }

      const now = new Date().toISOString();
      const updatedLogs = [
        ...target.logs,
        logEntry('info', `Rolled back active site to v${target.version} at ${now}.`),
      ];

      for (const doc of siblingsSnap.docs) {
        if (doc.id === target.id) {
          tx.set(doc.ref, { isActive: true, status: 'live', logs: updatedLogs }, { merge: true });
        } else if ((doc.data() as { isActive?: boolean }).isActive) {
          tx.set(doc.ref, { isActive: false, status: 'superseded' }, { merge: true });
        }
      }

      tx.set(
        projectRef,
        {
          activeDeploymentId: target.id,
          status: 'live',
          publishedAt: now,
          updatedAt: now,
        },
        { merge: true },
      );

      return {
        ...target,
        isActive: true,
        status: 'live',
        logs: updatedLogs,
        projectName: typedProject.name,
        projectSlug: typedProject.slug,
        liveUrl: buildPublicSiteUrl(typedProject.slug),
      };
    },
  });
}

export async function deleteDeploymentForOwner(deploymentId: string, uid: string): Promise<void> {
  const { db, blobDb, bucket } = await requireDeployInfra();
  const targetRef = db.collection('deployments').doc(deploymentId);
  const snap = await targetRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Deployment not found.', 404);
  }

  const dep = deploymentDocSchema.parse(snap.data());
  if (dep.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  if (dep.isActive) {
    throw new ProjectRepositoryError(
      'Cannot delete the currently active live deployment. Rollback or deploy a newer version first.',
      400,
    );
  }

  if (bucket) {
    await bucket.deleteFiles({ prefix: `${dep.storagePrefix}/` }).catch(() => undefined);
  }
  await deleteDeploymentBlobs(blobDb, deploymentId);
  await targetRef.delete();
}

export interface ServedSiteAsset {
  buffer: Buffer;
  contentType: string;
  cacheControl: string;
  version: number;
  resolvedPath: string;
}

/** Resolves /s/<slug>[[...path]] against the active live deployment (GCS or Firestore fallback). */
export async function serveLiveSiteAsset(
  slug: string,
  pathSegments: string[],
): Promise<ServedSiteAsset | null> {
  const db = getAdminDb();
  if (!db) {
    return null;
  }

  const slugSnap = await db.collection('slugs').doc(slug.toLowerCase()).get();
  if (!slugSnap.exists) return null;

  const { projectId } = slugSnap.data() as { projectId: string };
  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) return null;

  const project = projectSnap.data() as ProjectDoc;
  if (!project.activeDeploymentId || project.status === 'paused' || project.status === 'deleting') {
    return null;
  }

  const depSnap = await db.collection('deployments').doc(project.activeDeploymentId).get();
  if (!depSnap.exists) return null;

  const dep = deploymentDocSchema.parse(depSnap.data());
  const storage = getAdminStorage();
  const serverEnv = getServerEnv();
  const bucketName =
    serverEnv.FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const rawBucket =
    dep.storageBackend === 'firestore'
      ? null
      : dep.storageBackend === 's3'
        ? (createS3BucketFromConfig(serverEnv) as unknown as BlobBucket | null)
        : storage && bucketName
          ? (storage.bucket(bucketName) as unknown as BlobBucket)
          : null;
  const blobDb = db as unknown as BlobDb;

  const rawRequested = pathSegments.length > 0 ? pathSegments.join('/') : 'index.html';
  const normalized = normalizeRelativeFilePath(rawRequested);
  if (!normalized) return null;

  // Candidate paths allow clean URLs (/about -> about.html or about/index.html)
  const lastSegment = normalized.split('/').pop() ?? '';
  const candidates =
    pathSegments.length === 0
      ? ['index.html']
      : lastSegment.includes('.')
        ? [normalized]
        : [normalized, `${normalized}.html`, `${normalized}/index.html`];

  for (const candidate of candidates) {
    const loaded = await getDeploymentBlob({
      db: blobDb,
      bucket: rawBucket,
      deploymentId: dep.id,
      storagePath: `${dep.storagePrefix}/${candidate}`,
      preferredBackend: dep.storageBackend,
    });
    if (!loaded) continue;

    const buffer = loaded.content;
    const validation = validateProjectFile(candidate, buffer.byteLength);
    const contentType = validation.ok
      ? validation.file.contentType
      : (loaded.contentType ?? 'application/octet-stream');

    return {
      buffer,
      contentType,
      cacheControl: 'public, max-age=0, must-revalidate',
      version: dep.version,
      resolvedPath: candidate,
    };
  }

  return null;
}

export interface DeploymentDiffReport {
  left: EnrichedDeployment;
  right: EnrichedDeployment;
  diff: DeploymentManifestDiff;
}

async function listDeploymentFileEntries(
  db: ReturnType<typeof requireFirestoreDb>,
  dep: EnrichedDeployment,
): Promise<DeploymentFileEntry[]> {
  const snap = await db.collection('deployments').doc(dep.id).collection('blobs').get();
  if (snap.empty) {
    return [];
  }

  const entries: DeploymentFileEntry[] = [];
  for (const docSnap of snap.docs) {
    const data = docSnap.data() as Record<string, unknown>;
    const decoded = decodeFirestoreBlobDoc(data);
    if (!decoded) continue;
    const rawPath =
      typeof data.relativePath === 'string'
        ? data.relativePath
        : typeof data.storagePath === 'string'
          ? data.storagePath.replace(`${dep.storagePrefix}/`, '')
          : docSnap.id;
    entries.push({
      path: rawPath,
      sizeBytes: decoded.sizeBytes,
      sha256: createHash('sha256').update(decoded.content).digest('hex'),
    });
  }
  return entries;
}

/** Compares two owner-verified deployment versions with file and byte deltas. */
export async function compareDeployments(
  uid: string,
  leftDeploymentId: string,
  rightDeploymentId: string,
): Promise<DeploymentDiffReport> {
  const db = requireFirestoreDb();
  const [left, right] = await Promise.all([
    getDeploymentForOwner(leftDeploymentId, uid),
    getDeploymentForOwner(rightDeploymentId, uid),
  ]);

  if (left.projectId !== right.projectId) {
    throw new ProjectRepositoryError(
      'Can only compare deployments belonging to the same project.',
      400,
    );
  }

  const [leftFiles, rightFiles] = await Promise.all([
    listDeploymentFileEntries(db, left),
    listDeploymentFileEntries(db, right),
  ]);

  return {
    left,
    right,
    diff: computeDeploymentManifestDiff(leftFiles, rightFiles),
  };
}

/** Enforces deployment version retention while never deleting the active live deployment. */
export async function pruneDeploymentRetention(
  projectId: string,
  uid: string,
  keepCount = 8,
): Promise<{ deletedIds: string[] }> {
  const db = requireFirestoreDb();
  const projSnap = await db.collection('projects').doc(projectId).get();
  if (!projSnap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }
  const project = projSnap.data() as ProjectDoc;
  if (project.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  const deps = await listUserDeployments(uid, projectId);
  const candidates = selectRetentionDeletionCandidates(
    deps,
    project.activeDeploymentId ?? null,
    keepCount,
  );

  const deletedIds: string[] = [];
  for (const dep of candidates) {
    await deleteDeploymentForOwner(dep.id, uid);
    deletedIds.push(dep.id);
  }

  return { deletedIds };
}
