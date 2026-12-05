import 'server-only';
import { createHash } from 'node:crypto';
import { PLAN_LIMITS } from '@/lib/constants/plans';
import { getClientEnv, getServerEnv } from '@/lib/env';
import {
  isImageFilePath,
  isTextFilePath,
  MAX_FILE_SIZE_BYTES,
  MAX_ZIP_SIZE_BYTES,
  normalizeRelativeFilePath,
  validateProjectFile,
  type ValidatedFileInfo,
} from '@/lib/files/validation';
import { extractValidatedZipEntries } from '@/lib/files/zip-extract';
import { getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  fileDocSchema,
  type FileDoc,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

export function fileIdFromPath(path: string): string {
  const hash = createHash('sha256').update(path).digest('hex');
  return `file_${hash.slice(0, 24)}`;
}

export function buildStorageObjectPath(
  uid: string,
  projectId: string,
  relativePath: string,
): string {
  return `users/${uid}/projects/${projectId}/${relativePath}`;
}

function requireStorageAndDb() {
  const db = getAdminDb();
  const storage = getAdminStorage();
  if (!db || !storage) {
    throw new ProjectRepositoryError(
      'Firebase Admin Firestore & Storage must be configured in .env.local.',
      503,
    );
  }

  const bucketName =
    getServerEnv().FIREBASE_STORAGE_BUCKET ?? getClientEnv().NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucketName) {
    throw new ProjectRepositoryError(
      'FIREBASE_STORAGE_BUCKET is missing in server environment.',
      503,
    );
  }

  return { db, bucket: storage.bucket(bucketName) };
}

async function assertProjectOwner(projectId: string, uid: string): Promise<ProjectDoc> {
  const { db } = requireStorageAndDb();
  const snap = await db.collection('projects').doc(projectId).get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }

  const project = snap.data() as ProjectDoc;
  if (project.ownerId !== uid) {
    throw new ProjectRepositoryError('Forbidden.', 403);
  }
  return project;
}

function getEffectiveStorageLimit(user: UserDoc): number {
  return PLAN_LIMITS[user.plan]?.maxStorageBytes ?? PLAN_LIMITS.free.maxStorageBytes;
}

async function recalculateStorageTotals(
  projectId: string,
  uid: string,
): Promise<{ projectTotalBytes: number; userStorageUsed: number }> {
  const { db } = requireStorageAndDb();
  const now = new Date().toISOString();

  const filesSnap = await db.collection('projects').doc(projectId).collection('files').get();
  const projectTotalBytes = filesSnap.docs.reduce(
    (sum, doc) => sum + ((doc.data() as { sizeBytes?: number }).sizeBytes ?? 0),
    0,
  );

  await db.collection('projects').doc(projectId).set(
    {
      totalBytes: projectTotalBytes,
      updatedAt: now,
    },
    { merge: true },
  );

  const userProjectsSnap = await db.collection('projects').where('ownerId', '==', uid).get();
  const userStorageUsed = userProjectsSnap.docs.reduce(
    (sum, doc) => sum + ((doc.data() as { totalBytes?: number }).totalBytes ?? 0),
    0,
  );

  await db.collection('users').doc(uid).set(
    {
      storageUsed: userStorageUsed,
      updatedAt: now,
    },
    { merge: true },
  );

  return { projectTotalBytes, userStorageUsed };
}

export interface ProjectFilesListing {
  files: FileDoc[];
  projectTotalBytes: number;
  storageUsed: number;
  storageLimit: number;
}

export async function listProjectFiles(
  projectId: string,
  user: UserDoc,
): Promise<ProjectFilesListing> {
  const { db } = requireStorageAndDb();
  const project = await assertProjectOwner(projectId, user.uid);
  const snap = await db.collection('projects').doc(projectId).collection('files').get();
  const files = snap.docs
    .map((doc) => fileDocSchema.parse(doc.data()))
    .sort((a, b) => a.path.localeCompare(b.path));

  const projectTotalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  return {
    files,
    projectTotalBytes: project.totalBytes ?? projectTotalBytes,
    storageUsed: user.storageUsed,
    storageLimit: getEffectiveStorageLimit(user),
  };
}

export interface IncomingUploadItem {
  relativePath: string;
  buffer: Buffer;
}

export async function uploadProjectFiles(
  projectId: string,
  user: UserDoc,
  incomingItems: IncomingUploadItem[],
): Promise<{
  uploaded: FileDoc[];
  rejected: Array<{ path: string; reason: string }>;
  storageUsed: number;
  storageLimit: number;
  projectTotalBytes: number;
}> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, user.uid);

  const pendingFiles: Array<{ file: ValidatedFileInfo; buffer: Buffer }> = [];
  const rejected: Array<{ path: string; reason: string }> = [];

  for (const item of incomingItems) {
    if (item.relativePath.toLowerCase().endsWith('.zip')) {
      try {
        const extracted = await extractValidatedZipEntries(item.buffer, {
          requireIndexHtml: true,
        });
        pendingFiles.push(...extracted.entries);
        rejected.push(...extracted.rejected);
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : 'Failed to extract ZIP archive.';
        if (incomingItems.length === 1) {
          throw new ProjectRepositoryError(reason, 400);
        }
        rejected.push({
          path: item.relativePath,
          reason,
        });
      }
      continue;
    }

    const validation = validateProjectFile(item.relativePath, item.buffer.byteLength);
    if (!validation.ok) {
      rejected.push({ path: item.relativePath, reason: validation.reason });
      continue;
    }

    pendingFiles.push({ file: validation.file, buffer: item.buffer });
  }

  if (pendingFiles.length === 0) {
    throw new ProjectRepositoryError(rejected[0]?.reason ?? 'No valid files found to upload.', 400);
  }

  // Deduplicate by target path (last wins)
  const dedupedByPath = new Map<string, { file: ValidatedFileInfo; buffer: Buffer }>();
  for (const entry of pendingFiles) {
    dedupedByPath.set(entry.file.path, entry);
  }
  const finalBatch = Array.from(dedupedByPath.values());

  // Enforce plan storage quota before writing to Storage
  const existingFilesSnap = await db
    .collection('projects')
    .doc(projectId)
    .collection('files')
    .get();
  const existingBytesByPath = new Map<string, number>();
  for (const doc of existingFilesSnap.docs) {
    const data = doc.data() as FileDoc;
    existingBytesByPath.set(data.path, data.sizeBytes);
  }

  let netAddedBytes = 0;
  for (const entry of finalBatch) {
    const prev = existingBytesByPath.get(entry.file.path) ?? 0;
    netAddedBytes += entry.buffer.byteLength - prev;
  }

  const storageLimit = getEffectiveStorageLimit(user);
  if (user.storageUsed + netAddedBytes > storageLimit) {
    throw new ProjectRepositoryError(
      `Storage quota exceeded for your ${user.plan} plan. Free up space or upgrade to upload more files.`,
      413,
    );
  }

  const now = new Date().toISOString();
  const uploaded: FileDoc[] = [];

  for (const entry of finalBatch) {
    const fileId = fileIdFromPath(entry.file.path);
    const storagePath = buildStorageObjectPath(user.uid, projectId, entry.file.path);
    const sha256 = createHash('sha256').update(entry.buffer).digest('hex');

    await bucket.file(storagePath).save(entry.buffer, {
      contentType: entry.file.contentType,
      resumable: false,
      metadata: {
        cacheControl: 'private, max-age=0, must-revalidate',
      },
    });

    const docRef = db.collection('projects').doc(projectId).collection('files').doc(fileId);
    const prevSnap = await docRef.get();
    const createdAt = prevSnap.exists
      ? ((prevSnap.data() as Partial<FileDoc>).createdAt ?? now)
      : now;

    const fileDoc = fileDocSchema.parse({
      id: fileId,
      projectId,
      deploymentId: null,
      ownerId: user.uid,
      path: entry.file.path,
      contentType: entry.file.contentType,
      sizeBytes: entry.buffer.byteLength,
      sha256,
      storagePath,
      publicUrl: null,
      createdAt,
      updatedAt: now,
    });

    await docRef.set(fileDoc);
    uploaded.push(fileDoc);
  }

  const totals = await recalculateStorageTotals(projectId, user.uid);

  return {
    uploaded,
    rejected,
    storageUsed: totals.userStorageUsed,
    storageLimit,
    projectTotalBytes: totals.projectTotalBytes,
  };
}

export async function readProjectFile(
  projectId: string,
  uid: string,
  fileId: string,
): Promise<{
  file: FileDoc;
  buffer: Buffer;
  textContent: string | null;
  dataUrl: string | null;
}> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, uid);

  const docSnap = await db
    .collection('projects')
    .doc(projectId)
    .collection('files')
    .doc(fileId)
    .get();
  if (!docSnap.exists) {
    throw new ProjectRepositoryError('File not found.', 404);
  }

  const file = fileDocSchema.parse(docSnap.data());
  const [buffer] = await bucket.file(file.storagePath).download();

  const textContent = isTextFilePath(file.path) ? buffer.toString('utf-8') : null;
  const dataUrl = isImageFilePath(file.path)
    ? `data:${file.contentType};base64,${buffer.toString('base64')}`
    : null;

  return { file, buffer, textContent, dataUrl };
}

export async function readProjectFileByRelativePath(
  projectId: string,
  uid: string,
  relativePath: string,
): Promise<{ file: FileDoc; buffer: Buffer }> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, uid);

  const fileId = fileIdFromPath(relativePath);
  const docSnap = await db
    .collection('projects')
    .doc(projectId)
    .collection('files')
    .doc(fileId)
    .get();
  if (!docSnap.exists) {
    throw new ProjectRepositoryError(`File "${relativePath}" not found.`, 404);
  }

  const file = fileDocSchema.parse(docSnap.data());
  const [buffer] = await bucket.file(file.storagePath).download();
  return { file, buffer };
}

export async function saveProjectFileContent(
  projectId: string,
  user: UserDoc,
  fileId: string,
  content: string,
): Promise<{ file: FileDoc; storageUsed: number; projectTotalBytes: number }> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, user.uid);

  const docRef = db.collection('projects').doc(projectId).collection('files').doc(fileId);
  const docSnap = await docRef.get();
  if (!docSnap.exists) {
    throw new ProjectRepositoryError('File not found.', 404);
  }

  const existing = fileDocSchema.parse(docSnap.data());
  const buffer = Buffer.from(content, 'utf-8');
  const validation = validateProjectFile(existing.path, buffer.byteLength);
  if (!validation.ok) {
    throw new ProjectRepositoryError(validation.reason, 400);
  }

  const storageLimit = getEffectiveStorageLimit(user);
  const delta = buffer.byteLength - existing.sizeBytes;
  if (user.storageUsed + delta > storageLimit) {
    throw new ProjectRepositoryError('Storage quota exceeded for your plan.', 413);
  }

  const sha256 = createHash('sha256').update(buffer).digest('hex');
  await bucket.file(existing.storagePath).save(buffer, {
    contentType: existing.contentType,
    resumable: false,
  });

  const now = new Date().toISOString();
  const updated = fileDocSchema.parse({
    ...existing,
    sizeBytes: buffer.byteLength,
    sha256,
    updatedAt: now,
  });

  await docRef.set(updated);
  const totals = await recalculateStorageTotals(projectId, user.uid);

  return {
    file: updated,
    storageUsed: totals.userStorageUsed,
    projectTotalBytes: totals.projectTotalBytes,
  };
}

export async function renameOrMoveProjectFile(
  projectId: string,
  uid: string,
  fileId: string,
  nextRawPath: string,
): Promise<FileDoc> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, uid);

  const oldRef = db.collection('projects').doc(projectId).collection('files').doc(fileId);
  const oldSnap = await oldRef.get();
  if (!oldSnap.exists) {
    throw new ProjectRepositoryError('File not found.', 404);
  }

  const existing = fileDocSchema.parse(oldSnap.data());
  const validation = validateProjectFile(nextRawPath, existing.sizeBytes);
  if (!validation.ok) {
    throw new ProjectRepositoryError(validation.reason, 400);
  }

  if (validation.file.path === existing.path) {
    return existing;
  }

  const nextId = fileIdFromPath(validation.file.path);
  const nextRef = db.collection('projects').doc(projectId).collection('files').doc(nextId);
  const collision = await nextRef.get();
  if (collision.exists) {
    throw new ProjectRepositoryError(`A file already exists at "${validation.file.path}".`, 409);
  }

  const nextStoragePath = buildStorageObjectPath(uid, projectId, validation.file.path);
  await bucket.file(existing.storagePath).copy(bucket.file(nextStoragePath));
  await bucket.file(existing.storagePath).delete({ ignoreNotFound: true });

  const now = new Date().toISOString();
  const movedDoc = fileDocSchema.parse({
    ...existing,
    id: nextId,
    path: validation.file.path,
    contentType: validation.file.contentType,
    storagePath: nextStoragePath,
    updatedAt: now,
  });

  const batch = db.batch();
  batch.set(nextRef, movedDoc);
  batch.delete(oldRef);
  await batch.commit();

  return movedDoc;
}

export async function deleteProjectFile(
  projectId: string,
  user: UserDoc,
  fileId: string,
): Promise<{ storageUsed: number; projectTotalBytes: number }> {
  const { db, bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, user.uid);

  const docRef = db.collection('projects').doc(projectId).collection('files').doc(fileId);
  const snap = await docRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('File not found.', 404);
  }

  const file = fileDocSchema.parse(snap.data());
  await bucket.file(file.storagePath).delete({ ignoreNotFound: true });
  await docRef.delete();

  const totals = await recalculateStorageTotals(projectId, user.uid);
  return {
    storageUsed: totals.userStorageUsed,
    projectTotalBytes: totals.projectTotalBytes,
  };
}

/** Validates and ingests a large file or ZIP uploaded directly to Firebase Storage staging. */
export async function ingestStagedProjectFile(
  projectId: string,
  user: UserDoc,
  storageObjectPath: string,
  originalName: string,
): Promise<{
  uploaded: FileDoc[];
  rejected: Array<{ path: string; reason: string }>;
  storageUsed: number;
  storageLimit: number;
  projectTotalBytes: number;
}> {
  const { bucket } = requireStorageAndDb();
  await assertProjectOwner(projectId, user.uid);

  const normalizedStoragePath = storageObjectPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const expectedPrefix = `users/${user.uid}/staging/${projectId}/`;
  if (
    !normalizedStoragePath.startsWith(expectedPrefix) ||
    normalizedStoragePath.includes('..') ||
    normalizedStoragePath.includes('\0')
  ) {
    throw new ProjectRepositoryError('Invalid staged upload path.', 400);
  }

  const normalizedRelative = normalizeRelativeFilePath(originalName);
  if (!normalizedRelative) {
    throw new ProjectRepositoryError('Invalid staged file name.', 400);
  }

  const stagedRef = bucket.file(normalizedStoragePath);
  const [exists] = await stagedRef.exists();
  if (!exists) {
    throw new ProjectRepositoryError('Staged upload object was not found in Storage.', 404);
  }

  try {
    const [metadata] = await stagedRef.getMetadata();
    const rawSize = Number(metadata.size ?? 0);
    const isZip = normalizedRelative.toLowerCase().endsWith('.zip');
    const maxAllowed = isZip ? MAX_ZIP_SIZE_BYTES : MAX_FILE_SIZE_BYTES;
    if (!Number.isFinite(rawSize) || rawSize <= 0 || rawSize > maxAllowed) {
      throw new ProjectRepositoryError(
        isZip
          ? 'Staged ZIP exceeds the 50 MB upload limit.'
          : 'Staged file exceeds the 25 MB per-file limit.',
        413,
      );
    }

    const [buffer] = await stagedRef.download();
    return await uploadProjectFiles(projectId, user, [
      {
        relativePath: normalizedRelative,
        buffer,
      },
    ]);
  } finally {
    await stagedRef.delete({ ignoreNotFound: true }).catch(() => undefined);
  }
}

export interface GlobalUserFileItem extends FileDoc {
  projectName: string;
  projectSlug: string;
}

/** Lists all stored workspace files across every project owned by the user. */
export async function listAllUserFiles(user: UserDoc): Promise<{
  projects: ProjectDoc[];
  files: GlobalUserFileItem[];
  storageUsed: number;
  storageLimit: number;
}> {
  const { db } = requireStorageAndDb();
  const projectsSnap = await db.collection('projects').where('ownerId', '==', user.uid).get();
  const projects = projectsSnap.docs
    .map((doc) => doc.data() as ProjectDoc)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const perProjectFiles = await Promise.all(
    projects.map(async (project) => {
      const snap = await db.collection('projects').doc(project.id).collection('files').get();
      return snap.docs.map((doc) => ({
        ...fileDocSchema.parse(doc.data()),
        projectName: project.name,
        projectSlug: project.slug,
      }));
    }),
  );

  const files = perProjectFiles.flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const computedTotal = files.reduce((sum, item) => sum + item.sizeBytes, 0);

  return {
    projects,
    files,
    storageUsed: Math.max(user.storageUsed, computedTotal),
    storageLimit: getEffectiveStorageLimit(user),
  };
}
