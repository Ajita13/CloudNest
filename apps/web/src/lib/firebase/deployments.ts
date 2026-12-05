import 'server-only';
import { randomUUID } from 'node:crypto';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { builderDocumentSchema } from '@/lib/builder/types';
import { optimizeDeploymentAsset } from '@/lib/deploy/optimize';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { normalizeRelativeFilePath, validateProjectFile } from '@/lib/files/validation';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { recordActivity, recordNotification } from '@/lib/firebase/activity';
import { uploadProjectFiles } from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { buildPublicSiteUrl } from '@/lib/security/origin-isolation';
import {
  deploymentDocSchema,
  type DeploymentDoc,
  type FileDoc,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

function requireInfra() {
  const db = getAdminDb();
  const storage = getAdminStorage();
  if (!db || !storage) {
    throw new ProjectRepositoryError('Firebase Admin Firestore & Storage are not configured.', 503);
  }
  const bucketName =
    getServerEnv().FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucketName) {
    throw new ProjectRepositoryError('FIREBASE_STORAGE_BUCKET is missing.', 503);
  }
  return { db, bucket: storage.bucket(bucketName) };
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

/**
 * Executes a full project deployment:
 * queued -> building (optimize HTML/CSS/JS/SVG) -> uploading (sites/{slug}/v{n}/) -> live/failed.
 */
export async function deployProject(
  user: UserDoc,
  input: { projectId: string; commitMessage?: string },
): Promise<EnrichedDeployment> {
  const { db, bucket } = requireInfra();
  const projectRef = db.collection('projects').doc(input.projectId);
  const projectSnap = await projectRef.get();

  if (!projectSnap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }

  const project = projectSnap.data() as ProjectDoc;
  if (project.ownerId !== user.uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  // Determine next monotonic version
  const existingDepsSnap = await db
    .collection('deployments')
    .where('projectId', '==', project.id)
    .get();
  const maxVersion = existingDepsSnap.docs.reduce(
    (max, d) => Math.max(max, (d.data() as { version?: number }).version ?? 0),
    0,
  );
  const version = maxVersion + 1;
  const deploymentId = `dep_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const storagePrefix = `sites/${project.slug}/v${version}`;
  const startTime = Date.now();
  const createdAt = new Date().toISOString();

  const logs = [
    logEntry('info', `Queued deployment v${version} for "${project.name}" (${project.slug}).`),
  ];

  let currentDoc: DeploymentDoc = deploymentDocSchema.parse({
    id: deploymentId,
    projectId: project.id,
    ownerId: user.uid,
    version,
    sourceType: project.sourceType,
    commitSha: null,
    commitMessage: input.commitMessage?.trim() || `Publish v${version}`,
    status: 'queued',
    storagePrefix,
    entryFile: 'index.html',
    fileCount: 0,
    totalBytes: 0,
    buildDurationMs: null,
    logs,
    errorMessage: null,
    isActive: false,
    createdAt,
    finishedAt: null,
  });

  const depRef = db.collection('deployments').doc(deploymentId);
  await depRef.set(currentDoc);
  await projectRef.set(
    { status: 'building', latestDeploymentId: deploymentId, updatedAt: createdAt },
    { merge: true },
  );

  try {
    // Stage 1: Building & Collecting files
    logs.push(logEntry('info', 'Collecting project source files from workspace...'));
    currentDoc = { ...currentDoc, status: 'building', logs: [...logs] };
    await depRef.set({ status: 'building', logs: currentDoc.logs }, { merge: true });

    let filesSnap = await projectRef.collection('files').get();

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
        filesSnap = await projectRef.collection('files').get();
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
      const [rawBuffer] = await bucket.file(fileDoc.storagePath).download();
      const opt = optimizeDeploymentAsset(fileDoc.path, rawBuffer);
      totalSavedBytes += opt.savedBytes;
      optimizedBundle.push({
        path: fileDoc.path,
        contentType: fileDoc.contentType,
        buffer: opt.buffer,
      });
    }

    logs.push(
      logEntry(
        'info',
        `Optimized ${optimizedBundle.length} file(s) (saved ${totalSavedBytes} bytes).`,
      ),
    );

    // Stage 2: Uploading snapshot to sites/{slug}/v{n}/
    logs.push(logEntry('info', `Uploading versioned snapshot to ${storagePrefix}/...`));
    currentDoc = { ...currentDoc, status: 'uploading', logs: [...logs] };
    await depRef.set({ status: 'uploading', logs: currentDoc.logs }, { merge: true });

    let totalBytes = 0;
    for (const item of optimizedBundle) {
      totalBytes += item.buffer.byteLength;
      const isHtml = item.path.endsWith('.html') || item.path.endsWith('.htm');
      await bucket.file(`${storagePrefix}/${item.path}`).save(item.buffer, {
        contentType: item.contentType,
        resumable: false,
        metadata: {
          cacheControl: isHtml
            ? 'public, max-age=60, stale-while-revalidate=300'
            : 'public, max-age=3600',
        },
      });
    }

    // Stage 3: Flip active pointer atomically
    const finishedAt = new Date().toISOString();
    const buildDurationMs = Math.max(1, Date.now() - startTime);
    logs.push(
      logEntry(
        'info',
        `Deployment v${version} is LIVE at /s/${project.slug} in ${(buildDurationMs / 1000).toFixed(2)}s.`,
      ),
    );

    const batch = db.batch();
    for (const doc of existingDepsSnap.docs) {
      const data = doc.data() as Partial<DeploymentDoc>;
      if (data.isActive) {
        batch.set(doc.ref, { isActive: false, status: 'superseded' }, { merge: true });
      }
    }

    currentDoc = deploymentDocSchema.parse({
      ...currentDoc,
      status: 'live',
      fileCount: optimizedBundle.length,
      totalBytes,
      buildDurationMs,
      logs,
      isActive: true,
      finishedAt,
    });

    batch.set(depRef, currentDoc);
    batch.set(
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

    await batch.commit();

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
    const message = err instanceof Error ? err.message : 'Deployment failed unexpectedly.';
    const finishedAt = new Date().toISOString();
    const buildDurationMs = Math.max(1, Date.now() - startTime);
    logs.push(logEntry('error', message));

    currentDoc = deploymentDocSchema.parse({
      ...currentDoc,
      status: 'failed',
      errorMessage: message,
      buildDurationMs,
      logs,
      isActive: false,
      finishedAt,
    });

    await depRef.set(currentDoc);
    await projectRef.set({ status: 'failed', updatedAt: finishedAt }, { merge: true });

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

    return {
      ...currentDoc,
      projectName: project.name,
      projectSlug: project.slug,
      liveUrl: buildPublicSiteUrl(project.slug),
    };
  }
}

export async function listUserDeployments(
  uid: string,
  projectId?: string,
): Promise<EnrichedDeployment[]> {
  const { db } = requireInfra();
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
  const { db } = requireInfra();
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
  const { db } = requireInfra();
  const targetRef = db.collection('deployments').doc(deploymentId);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) {
    throw new ProjectRepositoryError('Deployment not found.', 404);
  }

  const target = deploymentDocSchema.parse(targetSnap.data());
  if (target.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  if (target.status === 'failed' || target.status === 'queued' || target.status === 'building') {
    throw new ProjectRepositoryError('Cannot rollback to a failed or incomplete deployment.', 400);
  }

  const projectRef = db.collection('projects').doc(target.projectId);
  const projectSnap = await projectRef.get();
  if (!projectSnap.exists) {
    throw new ProjectRepositoryError('Parent project not found.', 404);
  }
  const project = projectSnap.data() as ProjectDoc;

  const siblingsSnap = await db
    .collection('deployments')
    .where('projectId', '==', target.projectId)
    .get();

  const now = new Date().toISOString();
  const updatedLogs = [
    ...target.logs,
    logEntry('info', `Rolled back active site to v${target.version} at ${now}.`),
  ];

  const batch = db.batch();
  for (const doc of siblingsSnap.docs) {
    if (doc.id === target.id) {
      batch.set(doc.ref, { isActive: true, status: 'live', logs: updatedLogs }, { merge: true });
    } else if ((doc.data() as { isActive?: boolean }).isActive) {
      batch.set(doc.ref, { isActive: false, status: 'superseded' }, { merge: true });
    }
  }

  batch.set(
    projectRef,
    {
      activeDeploymentId: target.id,
      status: 'live',
      publishedAt: now,
      updatedAt: now,
    },
    { merge: true },
  );

  await batch.commit();

  return {
    ...target,
    isActive: true,
    status: 'live',
    logs: updatedLogs,
    projectName: project.name,
    projectSlug: project.slug,
    liveUrl: buildPublicSiteUrl(project.slug),
  };
}

export async function deleteDeploymentForOwner(deploymentId: string, uid: string): Promise<void> {
  const { db, bucket } = requireInfra();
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

  await bucket.deleteFiles({ prefix: `${dep.storagePrefix}/` }).catch(() => undefined);
  await targetRef.delete();
}

export interface ServedSiteAsset {
  buffer: Buffer;
  contentType: string;
  cacheControl: string;
  version: number;
}

/** Resolves /s/<slug>[[...path]] against the active live deployment in Firebase Storage. */
export async function serveLiveSiteAsset(
  slug: string,
  pathSegments: string[],
): Promise<ServedSiteAsset | null> {
  const db = getAdminDb();
  const storage = getAdminStorage();
  const bucketName =
    getServerEnv().FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;

  if (!db || !storage || !bucketName) {
    return null;
  }

  const slugSnap = await db.collection('slugs').doc(slug.toLowerCase()).get();
  if (!slugSnap.exists) return null;

  const { projectId } = slugSnap.data() as { projectId: string };
  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) return null;

  const project = projectSnap.data() as ProjectDoc;
  if (!project.activeDeploymentId || project.status === 'paused') {
    return null;
  }

  const depSnap = await db.collection('deployments').doc(project.activeDeploymentId).get();
  if (!depSnap.exists) return null;

  const dep = deploymentDocSchema.parse(depSnap.data());
  const bucket = storage.bucket(bucketName);

  const rawRequested = pathSegments.length > 0 ? pathSegments.join('/') : 'index.html';
  const normalized = normalizeRelativeFilePath(rawRequested);
  if (!normalized) return null;

  // Candidate paths allow clean URLs (/about -> about.html or about/index.html)
  const candidates =
    pathSegments.length === 0
      ? ['index.html']
      : normalized.includes('.')
        ? [normalized]
        : [normalized, `${normalized}.html`, `${normalized}/index.html`];

  for (const candidate of candidates) {
    const objectRef = bucket.file(`${dep.storagePrefix}/${candidate}`);
    const [exists] = await objectRef.exists();
    if (!exists) continue;

    const [buffer] = await objectRef.download();
    const validation = validateProjectFile(candidate, buffer.byteLength);
    const contentType = validation.ok ? validation.file.contentType : 'application/octet-stream';
    const isHtml = candidate.endsWith('.html') || candidate.endsWith('.htm');

    return {
      buffer,
      contentType,
      cacheControl: isHtml
        ? 'public, max-age=60, stale-while-revalidate=300'
        : 'public, max-age=3600',
      version: dep.version,
    };
  }

  return null;
}
