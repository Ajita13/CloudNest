import 'server-only';
import { randomUUID } from 'node:crypto';
import { PLAN_LIMITS } from '@/lib/constants/plans';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import {
  assertFirestoreProjectQuota,
  BlobStoreError,
  copyProjectBlob,
  resolveStorageBackend,
  type BlobDb,
  type BlobStorageBackend,
} from '@/lib/firebase/blob-store';
import {
  assertProjectNotDeleting,
  buildVersionedProjectStoragePath,
  executeSafeProjectDeletion,
  runProjectMutationTransaction,
  withProjectMutationLease,
  type CleanupBucket,
  type CleanupDb,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { buildPublicSiteUrl } from '@/lib/security/origin-isolation';
import { createS3BucketFromConfig } from '@/lib/storage/s3-blob-bucket';
import {
  projectDocSchema,
  type DeploymentDoc,
  type DomainDoc,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';
import type { CreateProjectInput, UpdateProjectInput } from '@/lib/schemas/projects';
import { isReservedSlug } from '@/lib/utils/slug';

export class ProjectRepositoryError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ProjectRepositoryError';
    this.status = status;
  }
}

function toIsoString(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function normalizeProject(id: string, raw: Partial<ProjectDoc>, fallbackOwner: string): ProjectDoc {
  const nowIso = new Date().toISOString();
  const slug = raw.slug ?? id;
  return projectDocSchema.parse({
    id: raw.id ?? id,
    ownerId: raw.ownerId ?? fallbackOwner,
    name: raw.name ?? 'Untitled Site',
    slug,
    description: raw.description ?? '',
    sourceType: raw.sourceType ?? 'template',
    framework: raw.framework ?? 'static',
    templateId: raw.templateId ?? null,
    githubRepo: raw.githubRepo ?? null,
    builderState: raw.builderState ?? null,
    aiBlueprint: raw.aiBlueprint ?? null,
    websiteBlueprint: raw.websiteBlueprint ?? null,
    appArchitecture: raw.appArchitecture ?? null,
    verificationReport: raw.verificationReport ?? null,
    activeDeploymentId: raw.activeDeploymentId ?? null,
    latestDeploymentId: raw.latestDeploymentId ?? null,
    status: raw.status ?? 'draft',
    liveUrl: buildPublicSiteUrl(slug),
    thumbnailUrl: raw.thumbnailUrl ?? null,
    totalBytes: raw.totalBytes ?? 0,
    deletingStartedAt: raw.deletingStartedAt ?? null,
    createdAt: toIsoString(raw.createdAt, nowIso),
    updatedAt: toIsoString(raw.updatedAt, nowIso),
    publishedAt: raw.publishedAt ? toIsoString(raw.publishedAt, nowIso) : null,
  });
}

function requireDb() {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError(
      'Firebase Admin Firestore is not configured on the server.',
      503,
    );
  }
  return db;
}

export async function listUserProjects(uid: string): Promise<ProjectDoc[]> {
  const db = requireDb();
  const snap = await db.collection('projects').where('ownerId', '==', uid).get();
  return snap.docs
    .map((doc) => normalizeProject(doc.id, doc.data() as Partial<ProjectDoc>, uid))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function checkSlugAvailability(
  slug: string,
): Promise<{ available: boolean; reason?: string }> {
  if (isReservedSlug(slug)) {
    return { available: false, reason: 'This subdomain is reserved by CloudNest.' };
  }

  const db = requireDb();
  const slugSnap = await db.collection('slugs').doc(slug).get();
  if (slugSnap.exists) {
    return { available: false, reason: 'This slug is already claimed by another site.' };
  }

  return { available: true };
}

export async function createProjectForUser(
  user: UserDoc,
  input: CreateProjectInput,
): Promise<ProjectDoc> {
  if (isReservedSlug(input.slug)) {
    throw new ProjectRepositoryError('This slug is reserved by CloudNest.', 409);
  }

  const db = requireDb();
  const rootDomain = getClientEnv().NEXT_PUBLIC_ROOT_DOMAIN;
  const projectId = `proj_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();

  const existingProjectsSnap = await db
    .collection('projects')
    .where('ownerId', '==', user.uid)
    .get();
  const maxProjects = PLAN_LIMITS[user.plan]?.maxProjects ?? PLAN_LIMITS.free.maxProjects;
  if (existingProjectsSnap.size >= maxProjects) {
    throw new ProjectRepositoryError(
      `Plan limit reached (${maxProjects} sites on ${user.plan} plan).`,
      403,
    );
  }

  const newProject = projectDocSchema.parse({
    id: projectId,
    ownerId: user.uid,
    name: input.name,
    slug: input.slug,
    description: input.description,
    sourceType: input.sourceType,
    framework: input.framework,
    templateId: input.templateId,
    githubRepo: null,
    builderState: null,
    aiBlueprint: input.aiBlueprint ?? null,
    activeDeploymentId: null,
    latestDeploymentId: null,
    status: 'draft',
    liveUrl: `/s/${input.slug}`,
    thumbnailUrl: null,
    totalBytes: 0,
    deletingStartedAt: null,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
  });

  const subdomainHost = `${input.slug}.${rootDomain}`.toLowerCase();
  const subdomainDoc: DomainDoc = {
    id: subdomainHost,
    projectId,
    ownerId: user.uid,
    type: 'subdomain',
    slug: input.slug,
    verificationStatus: 'verified',
    verificationToken: `cn-sub-${projectId}`,
    dnsTarget: rootDomain,
    sslStatus: 'active',
    isPrimary: true,
    lastCheckedAt: now,
    verifiedAt: now,
    createdAt: now,
  };

  await db.runTransaction(async (tx) => {
    const slugRef = db.collection('slugs').doc(input.slug);
    const slugDoc = await tx.get(slugRef);
    if (slugDoc.exists) {
      throw new ProjectRepositoryError('This slug is already claimed. Choose another slug.', 409);
    }

    tx.set(slugRef, {
      projectId,
      ownerId: user.uid,
      createdAt: now,
    });
    tx.set(db.collection('projects').doc(projectId), newProject);
    tx.set(db.collection('domains').doc(subdomainHost), subdomainDoc);
  });

  return newProject;
}

export interface ProjectWorkspaceData {
  project: ProjectDoc;
  deployments: DeploymentDoc[];
  domains: DomainDoc[];
  totalVisits: number;
}

export async function getProjectWorkspace(
  projectId: string,
  uid: string,
): Promise<ProjectWorkspaceData> {
  const db = requireDb();
  const projectRef = db.collection('projects').doc(projectId);
  const projectSnap = await projectRef.get();

  if (!projectSnap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }

  const project = normalizeProject(projectSnap.id, projectSnap.data() as Partial<ProjectDoc>, uid);
  if (project.ownerId !== uid) {
    throw new ProjectRepositoryError('You do not have permission to access this project.', 403);
  }

  const [deploymentsSnap, domainsSnap, analyticsSnap] = await Promise.all([
    db.collection('deployments').where('projectId', '==', projectId).get(),
    db.collection('domains').where('projectId', '==', projectId).get(),
    db.collection('analytics').where('projectId', '==', projectId).get(),
  ]);

  const nowIso = new Date().toISOString();
  const deployments: DeploymentDoc[] = deploymentsSnap.docs
    .map((doc) => {
      const raw = doc.data() as Partial<DeploymentDoc>;
      return {
        id: raw.id ?? doc.id,
        projectId: raw.projectId ?? projectId,
        ownerId: raw.ownerId ?? uid,
        version: raw.version ?? 1,
        sourceType: raw.sourceType ?? project.sourceType,
        commitSha: raw.commitSha ?? null,
        commitMessage: raw.commitMessage ?? null,
        status: raw.status ?? 'ready',
        storagePrefix: raw.storagePrefix ?? '',
        entryFile: raw.entryFile ?? 'index.html',
        fileCount: raw.fileCount ?? 0,
        totalBytes: raw.totalBytes ?? 0,
        buildDurationMs: raw.buildDurationMs ?? null,
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        errorMessage: raw.errorMessage ?? null,
        isActive: Boolean(raw.isActive),
        createdAt: toIsoString(raw.createdAt, nowIso),
        finishedAt: raw.finishedAt ? toIsoString(raw.finishedAt, nowIso) : null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const domains: DomainDoc[] = domainsSnap.docs.map((doc) => doc.data() as DomainDoc);
  const totalVisits = analyticsSnap.docs.reduce(
    (sum, doc) => sum + ((doc.data() as { pageviews?: number }).pageviews ?? 0),
    0,
  );

  return {
    project,
    deployments,
    domains,
    totalVisits,
  };
}

export async function updateProjectForOwner(
  projectId: string,
  uid: string,
  input: UpdateProjectInput,
): Promise<ProjectDoc> {
  const db = requireDb();
  return runProjectMutationTransaction({
    db: db as unknown as ProjectTransactionDb,
    projectId,
    uid,
    action: 'updated',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, projectRef, project }) => {
      const existing = normalizeProject(projectRef.id, project as Partial<ProjectDoc>, uid);
      const now = new Date().toISOString();
      const updated = projectDocSchema.parse({
        ...existing,
        name: input.name ?? existing.name,
        description: input.description ?? existing.description,
        framework: input.framework ?? existing.framework,
        githubRepo: input.githubRepo !== undefined ? input.githubRepo : existing.githubRepo,
        updatedAt: now,
      });

      tx.set(
        projectRef,
        {
          name: updated.name,
          description: updated.description,
          framework: updated.framework,
          githubRepo: updated.githubRepo,
          updatedAt: now,
        },
        { merge: true },
      );

      return updated;
    },
  });
}

export async function duplicateProjectForOwner(
  projectId: string,
  user: UserDoc,
): Promise<ProjectDoc> {
  const db = requireDb();
  const txDb = db as unknown as ProjectTransactionDb;
  const cleanupDb = db as unknown as CleanupDb;

  return withProjectMutationLease(
    {
      db: txDb,
      projectId,
      uid: user.uid,
      action: 'duplicated',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) => {
      lease.assertActive();
      const sourceSnap = await db.collection('projects').doc(projectId).get();
      if (!sourceSnap.exists) {
        throw new ProjectRepositoryError('Source project not found.', 404);
      }

      const source = normalizeProject(
        sourceSnap.id,
        sourceSnap.data() as Partial<ProjectDoc>,
        user.uid,
      );
      if (source.ownerId !== user.uid) {
        throw new ProjectRepositoryError('Forbidden.', 403);
      }
      assertProjectNotDeleting(
        source.status,
        'duplicated',
        (message, status) => new ProjectRepositoryError(message, status),
      );

      const maxProjects = PLAN_LIMITS[user.plan]?.maxProjects ?? PLAN_LIMITS.free.maxProjects;
      const maxStorageBytes =
        PLAN_LIMITS[user.plan]?.maxStorageBytes ?? PLAN_LIMITS.free.maxStorageBytes;
      const existingProjectsSnap = await db
        .collection('projects')
        .where('ownerId', '==', user.uid)
        .get();
      if (existingProjectsSnap.size >= maxProjects) {
        throw new ProjectRepositoryError(
          `Plan limit reached (${maxProjects} sites on ${user.plan} plan).`,
          403,
        );
      }

      if (user.storageUsed + source.totalBytes > maxStorageBytes) {
        throw new ProjectRepositoryError(
          `Duplicating this project would exceed your ${user.plan} plan storage quota.`,
          413,
        );
      }

      const baseSlug = `${source.slug.slice(0, 38)}-copy`;
      let candidateSlug = baseSlug;
      for (let attempt = 1; attempt <= 15; attempt += 1) {
        const check = await checkSlugAvailability(candidateSlug);
        if (check.available) break;
        candidateSlug = `${source.slug.slice(0, 35)}-copy-${attempt + 1}`;
      }

      const duplicated = await createProjectForUser(user, {
        name: `${source.name.slice(0, 72)} (Copy)`,
        slug: candidateSlug,
        description: source.description,
        sourceType: source.sourceType,
        framework: source.framework,
        templateId: source.templateId,
      });

      const serverEnv = getServerEnv();
      const bucketName =
        serverEnv.FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
      const { bucket, mode } = await resolveStorageBackend(
        getAdminStorage(),
        bucketName,
        createS3BucketFromConfig(serverEnv),
      );
      const blobDb = db as unknown as BlobDb;

      try {
        // Clone workspace files & builder state if present
        const sourceFilesSnap = await db
          .collection('projects')
          .doc(projectId)
          .collection('files')
          .get();
        let copiedBytes = 0;
        const now = new Date().toISOString();

        if (sourceFilesSnap.size > 0) {
          const totalSourceBytes = sourceFilesSnap.docs.reduce(
            (sum, snap) => sum + ((snap.data() as { sizeBytes?: number }).sizeBytes ?? 0),
            0,
          );
          if (mode === 'firestore') {
            try {
              assertFirestoreProjectQuota(totalSourceBytes);
            } catch (err) {
              if (err instanceof BlobStoreError) {
                throw new ProjectRepositoryError(err.message, err.status);
              }
              throw err;
            }
          }

          for (const fileSnap of sourceFilesSnap.docs) {
            lease.assertActive();
            const fileData = fileSnap.data() as {
              id: string;
              path: string;
              contentType: string;
              sizeBytes: number;
              sha256: string;
              storagePath: string;
              storageBackend?: BlobStorageBackend;
            };
            const nextStoragePath = buildVersionedProjectStoragePath(
              user.uid,
              duplicated.id,
              fileData.path,
            );
            const copied = await copyProjectBlob({
              db: blobDb,
              bucket,
              sourceProjectId: projectId,
              sourceStoragePath: fileData.storagePath,
              sourceBackend: fileData.storageBackend,
              targetProjectId: duplicated.id,
              targetStoragePath: nextStoragePath,
              contentType: fileData.contentType,
            }).catch((err) => {
              if (err instanceof BlobStoreError) {
                throw new ProjectRepositoryError(err.message, err.status);
              }
              return null;
            });

            if (!copied) {
              continue;
            }

            copiedBytes += copied.sizeBytes;
            await db
              .collection('projects')
              .doc(duplicated.id)
              .collection('files')
              .doc(fileData.id)
              .set({
                ...fileData,
                projectId: duplicated.id,
                deploymentId: null,
                ownerId: user.uid,
                storagePath: nextStoragePath,
                storageBackend: copied.storageBackend,
                publicUrl: null,
                createdAt: now,
                updatedAt: now,
              });
          }
        }

        // Revalidate transactionally that source did not transition to deleting while copying files
        return await runProjectMutationTransaction({
          db: txDb,
          projectId,
          uid: user.uid,
          action: 'duplicated',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx }) => {
            const duplicatedRef = cleanupDb.collection('projects').doc(duplicated.id);
            const patch: Record<string, unknown> = { updatedAt: now };
            if (copiedBytes > 0) patch.totalBytes = copiedBytes;
            if (source.builderState) patch.builderState = source.builderState;
            if (source.aiBlueprint) patch.aiBlueprint = structuredClone(source.aiBlueprint);
            tx.set(duplicatedRef, patch, { merge: true });

            if (copiedBytes > 0) {
              const userRef = cleanupDb.collection('users').doc(user.uid);
              tx.set(
                userRef,
                {
                  storageUsed: user.storageUsed + copiedBytes,
                  updatedAt: now,
                },
                { merge: true },
              );
            }

            return {
              ...duplicated,
              totalBytes: copiedBytes > 0 ? copiedBytes : duplicated.totalBytes,
              builderState: source.builderState ?? null,
              aiBlueprint: source.aiBlueprint ? structuredClone(source.aiBlueprint) : null,
              updatedAt: copiedBytes > 0 ? now : duplicated.updatedAt,
            };
          },
        });
      } catch (err) {
        await executeSafeProjectDeletion({
          db: cleanupDb,
          bucket: bucket as unknown as CleanupBucket | null,
          projectId: duplicated.id,
          uid: user.uid,
          slug: duplicated.slug,
          recalculateUserQuota: true,
        }).catch(() => undefined);
        throw err;
      }
    },
  );
}

export async function deleteProjectForOwner(projectId: string, uid: string): Promise<void> {
  const db = requireDb();
  const projectRef = db.collection('projects').doc(projectId);
  const snap = await projectRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }

  const existing = normalizeProject(snap.id, snap.data() as Partial<ProjectDoc>, uid);
  if (existing.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }

  const serverEnv = getServerEnv();
  const bucketName =
    serverEnv.FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  const storage = getAdminStorage();
  const s3Bucket = createS3BucketFromConfig(serverEnv);
  const bucket: CleanupBucket | null = s3Bucket
    ? (s3Bucket as unknown as CleanupBucket)
    : storage && bucketName
      ? (storage.bucket(bucketName) as unknown as CleanupBucket)
      : null;

  await executeSafeProjectDeletion({
    db: db as unknown as CleanupDb,
    bucket,
    projectId,
    uid,
    slug: existing.slug,
    alreadyDeletingStartedAt: existing.deletingStartedAt ?? null,
    recalculateUserQuota: true,
    createError: (message, status) => new ProjectRepositoryError(message, status),
  });
}
