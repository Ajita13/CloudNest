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
import {
  assertFirestoreBlobSize,
  assertFirestoreProjectQuota,
  BlobStoreError,
  copyProjectBlob,
  deleteProjectBlob,
  getProjectBlob,
  putProjectBlob,
  resolveStorageBackend,
  type BlobBucket,
  type BlobDb,
  type BlobStorageBackend,
} from '@/lib/firebase/blob-store';
import {
  assertProjectStillMutableForStorage,
  buildVersionedProjectStoragePath,
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { createS3BucketFromConfig } from '@/lib/storage/s3-blob-bucket';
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
  return buildVersionedProjectStoragePath(uid, projectId, relativePath);
}

function toProjectRepositoryError(err: unknown): ProjectRepositoryError | null {
  if (err instanceof ProjectRepositoryError) {
    return err;
  }
  if (err instanceof BlobStoreError) {
    return new ProjectRepositoryError(err.message, err.status);
  }
  return null;
}

function requireFirestoreDb() {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError(
      'Firebase Admin Firestore must be configured in .env.local.',
      503,
    );
  }
  return db;
}

async function requireFileStorageInfra(): Promise<{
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

async function assertProjectOwner(projectId: string, uid: string): Promise<ProjectDoc> {
  const db = requireFirestoreDb();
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

async function recalculateUserStorageUsed(uid: string): Promise<number> {
  const db = requireFirestoreDb();
  const now = new Date().toISOString();
  const userProjectsSnap = await db.collection('projects').where('ownerId', '==', uid).get();
  const userStorageUsed = userProjectsSnap.docs.reduce((sum, doc) => {
    const data = doc.data() as { status?: string; totalBytes?: number };
    if (data.status === 'deleting') return sum;
    return sum + (data.totalBytes ?? 0);
  }, 0);

  await db.collection('users').doc(uid).set(
    {
      storageUsed: userStorageUsed,
      updatedAt: now,
    },
    { merge: true },
  );

  return userStorageUsed;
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
  const db = requireFirestoreDb();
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
  const { db, blobDb, bucket, mode } = await requireFileStorageInfra();
  const txDb = db as unknown as ProjectTransactionDb;

  return withProjectMutationLease(
    {
      db: txDb,
      projectId,
      uid: user.uid,
      action: 'updated with uploaded files',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) => {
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
        throw new ProjectRepositoryError(
          rejected[0]?.reason ?? 'No valid files found to upload.',
          400,
        );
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

      const existingProjectBytes = Array.from(existingBytesByPath.values()).reduce(
        (sum, value) => sum + value,
        0,
      );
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

      if (mode === 'firestore') {
        try {
          for (const entry of finalBatch) {
            assertFirestoreBlobSize(entry.buffer.byteLength, entry.file.path);
          }
          assertFirestoreProjectQuota(existingProjectBytes + netAddedBytes);
        } catch (err) {
          throw toProjectRepositoryError(err) ?? err;
        }
      }

      const preparedEntries: Array<{
        fileId: string;
        storagePath: string;
        storageBackend: BlobStorageBackend;
        sha256: string;
        file: ValidatedFileInfo;
        sizeBytes: number;
      }> = [];
      const uploadedTargetPaths: string[] = [];

      try {
        for (const entry of finalBatch) {
          lease.assertActive();
          await assertProjectStillMutableForStorage({
            db: txDb,
            projectId,
            uid: user.uid,
            action: 'updated with uploaded files',
            createError: (message, status) => new ProjectRepositoryError(message, status),
          });

          const fileId = fileIdFromPath(entry.file.path);
          const storagePath = buildStorageObjectPath(user.uid, projectId, entry.file.path);
          const sha256 = createHash('sha256').update(entry.buffer).digest('hex');

          uploadedTargetPaths.push(storagePath);

          const stored = await putProjectBlob({
            db: blobDb,
            bucket,
            projectId,
            storagePath,
            content: entry.buffer,
            contentType: entry.file.contentType,
          }).catch((err) => {
            throw toProjectRepositoryError(err) ?? err;
          });

          preparedEntries.push({
            fileId,
            storagePath,
            storageBackend: stored.storageBackend,
            sha256,
            file: entry.file,
            sizeBytes: entry.buffer.byteLength,
          });
        }

        const commitResult = await runProjectMutationTransaction({
          db: txDb,
          projectId,
          uid: user.uid,
          action: 'updated with uploaded files',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx, projectRef }) => {
            const latestFilesSnap = await tx.get(projectRef.collection('files'));
            const latestById = new Map<string, FileDoc>();
            for (const doc of latestFilesSnap.docs) {
              const parsed = fileDocSchema.parse(doc.data());
              latestById.set(parsed.id, parsed);
            }

            const now = new Date().toISOString();
            const uploaded: FileDoc[] = [];
            const obsoleteStoragePaths: string[] = [];

            for (const item of preparedEntries) {
              const prevDoc = latestById.get(item.fileId);
              if (prevDoc && prevDoc.storagePath !== item.storagePath) {
                obsoleteStoragePaths.push(prevDoc.storagePath);
              }
              const fileDoc = fileDocSchema.parse({
                id: item.fileId,
                projectId,
                deploymentId: null,
                ownerId: user.uid,
                path: item.file.path,
                contentType: item.file.contentType,
                sizeBytes: item.sizeBytes,
                sha256: item.sha256,
                storagePath: item.storagePath,
                storageBackend: item.storageBackend,
                publicUrl: null,
                createdAt: prevDoc?.createdAt ?? now,
                updatedAt: now,
              });
              latestById.set(item.fileId, fileDoc);
              uploaded.push(fileDoc);
            }

            const projectTotalBytes = Array.from(latestById.values()).reduce(
              (sum, f) => sum + f.sizeBytes,
              0,
            );

            for (const fileDoc of uploaded) {
              tx.set(projectRef.collection('files').doc(fileDoc.id), fileDoc);
            }
            tx.set(
              projectRef,
              {
                totalBytes: projectTotalBytes,
                updatedAt: now,
              },
              { merge: true },
            );

            return { uploaded, projectTotalBytes, obsoleteStoragePaths };
          },
        });

        // Clean superseded Storage versions only after Firestore commit succeeds
        await Promise.all(
          commitResult.obsoleteStoragePaths.map((p) =>
            deleteProjectBlob({ db: blobDb, bucket, projectId, storagePath: p }).catch(
              () => undefined,
            ),
          ),
        );

        const storageUsed = await recalculateUserStorageUsed(user.uid);
        return {
          uploaded: commitResult.uploaded,
          rejected,
          storageUsed,
          storageLimit,
          projectTotalBytes: commitResult.projectTotalBytes,
        };
      } catch (err) {
        await Promise.all(
          uploadedTargetPaths.map((p) =>
            deleteProjectBlob({ db: blobDb, bucket, projectId, storagePath: p }).catch(
              () => undefined,
            ),
          ),
        );
        throw toProjectRepositoryError(err) ?? err;
      }
    },
  );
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
  const { db, blobDb, bucket } = await requireFileStorageInfra();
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
  const loaded = await getProjectBlob({
    db: blobDb,
    bucket,
    projectId,
    storagePath: file.storagePath,
    preferredBackend: file.storageBackend,
  });
  if (!loaded) {
    throw new ProjectRepositoryError('File content not found in storage.', 404);
  }
  const buffer = loaded.content;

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
  const { db, blobDb, bucket } = await requireFileStorageInfra();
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
  const loaded = await getProjectBlob({
    db: blobDb,
    bucket,
    projectId,
    storagePath: file.storagePath,
    preferredBackend: file.storageBackend,
  });
  if (!loaded) {
    throw new ProjectRepositoryError(`File content for "${relativePath}" not found.`, 404);
  }
  return { file, buffer: loaded.content };
}

export async function saveProjectFileContent(
  projectId: string,
  user: UserDoc,
  fileId: string,
  content: string,
): Promise<{ file: FileDoc; storageUsed: number; projectTotalBytes: number }> {
  const { db, blobDb, bucket, mode } = await requireFileStorageInfra();
  const txDb = db as unknown as ProjectTransactionDb;

  return withProjectMutationLease(
    {
      db: txDb,
      projectId,
      uid: user.uid,
      action: 'updated with file edits',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) => {
      const projectRef = db.collection('projects').doc(projectId);
      const docRef = projectRef.collection('files').doc(fileId);
      const [projectSnap, docSnap] = await Promise.all([projectRef.get(), docRef.get()]);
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

      if (mode === 'firestore') {
        const currentProjectTotal =
          (projectSnap.data() as { totalBytes?: number } | undefined)?.totalBytes ??
          existing.sizeBytes;
        try {
          assertFirestoreBlobSize(buffer.byteLength, existing.path);
          assertFirestoreProjectQuota(currentProjectTotal + delta);
        } catch (err) {
          throw toProjectRepositoryError(err) ?? err;
        }
      }

      const sha256 = createHash('sha256').update(buffer).digest('hex');
      const nextStoragePath = buildStorageObjectPath(user.uid, projectId, existing.path);

      lease.assertActive();
      await assertProjectStillMutableForStorage({
        db: txDb,
        projectId,
        uid: user.uid,
        action: 'updated with file edits',
        createError: (message, status) => new ProjectRepositoryError(message, status),
      });

      const stored = await putProjectBlob({
        db: blobDb,
        bucket,
        projectId,
        storagePath: nextStoragePath,
        content: buffer,
        contentType: existing.contentType,
      }).catch((err) => {
        throw toProjectRepositoryError(err) ?? err;
      });

      try {
        const committed = await runProjectMutationTransaction({
          db: txDb,
          projectId,
          uid: user.uid,
          action: 'updated with file edits',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx, projectRef }) => {
            const fileDocRef = projectRef.collection('files').doc(fileId);
            const [latestFileSnap, allFilesSnap] = await Promise.all([
              tx.get(fileDocRef),
              tx.get(projectRef.collection('files')),
            ]);
            if (!latestFileSnap.exists) {
              throw new ProjectRepositoryError('File not found.', 404);
            }

            const latestExisting = fileDocSchema.parse(latestFileSnap.data());
            const now = new Date().toISOString();
            const updated = fileDocSchema.parse({
              ...latestExisting,
              storagePath: nextStoragePath,
              storageBackend: stored.storageBackend,
              sizeBytes: buffer.byteLength,
              sha256,
              updatedAt: now,
            });

            const projectTotalBytes = allFilesSnap.docs.reduce((sum, doc) => {
              if (doc.id === fileId) return sum + updated.sizeBytes;
              return sum + ((doc.data() as { sizeBytes?: number }).sizeBytes ?? 0);
            }, 0);

            tx.set(fileDocRef, updated);
            tx.set(
              projectRef,
              {
                totalBytes: projectTotalBytes,
                updatedAt: now,
              },
              { merge: true },
            );

            return {
              file: updated,
              projectTotalBytes,
              previousStoragePath: latestExisting.storagePath,
            };
          },
        });

        if (committed.previousStoragePath && committed.previousStoragePath !== nextStoragePath) {
          await deleteProjectBlob({
            db: blobDb,
            bucket,
            projectId,
            storagePath: committed.previousStoragePath,
          }).catch(() => undefined);
        }

        const storageUsed = await recalculateUserStorageUsed(user.uid);
        return {
          file: committed.file,
          storageUsed,
          projectTotalBytes: committed.projectTotalBytes,
        };
      } catch (err) {
        await deleteProjectBlob({
          db: blobDb,
          bucket,
          projectId,
          storagePath: nextStoragePath,
        }).catch(() => undefined);
        throw toProjectRepositoryError(err) ?? err;
      }
    },
  );
}

export async function renameOrMoveProjectFile(
  projectId: string,
  uid: string,
  fileId: string,
  nextRawPath: string,
): Promise<FileDoc> {
  const { db, blobDb, bucket } = await requireFileStorageInfra();
  const txDb = db as unknown as ProjectTransactionDb;

  return withProjectMutationLease(
    {
      db: txDb,
      projectId,
      uid,
      action: 'updated by moving or renaming files',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) => {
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
        throw new ProjectRepositoryError(
          `A file already exists at "${validation.file.path}".`,
          409,
        );
      }

      lease.assertActive();
      await assertProjectStillMutableForStorage({
        db: txDb,
        projectId,
        uid,
        action: 'updated by moving or renaming files',
        createError: (message, status) => new ProjectRepositoryError(message, status),
      });

      const nextStoragePath = buildStorageObjectPath(uid, projectId, validation.file.path);
      const copied = await copyProjectBlob({
        db: blobDb,
        bucket,
        sourceProjectId: projectId,
        sourceStoragePath: existing.storagePath,
        sourceBackend: existing.storageBackend,
        targetProjectId: projectId,
        targetStoragePath: nextStoragePath,
        contentType: validation.file.contentType,
      }).catch((err) => {
        throw toProjectRepositoryError(err) ?? err;
      });

      if (!copied) {
        throw new ProjectRepositoryError('Source file content not found in storage.', 404);
      }

      try {
        const committed = await runProjectMutationTransaction({
          db: txDb,
          projectId,
          uid,
          action: 'updated by moving or renaming files',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx, projectRef }) => {
            const txOldRef = projectRef.collection('files').doc(fileId);
            const txNextRef = projectRef.collection('files').doc(nextId);
            const [latestOldSnap, latestNextSnap] = await Promise.all([
              tx.get(txOldRef),
              tx.get(txNextRef),
            ]);
            if (!latestOldSnap.exists) {
              throw new ProjectRepositoryError('File not found.', 404);
            }
            if (latestNextSnap.exists) {
              throw new ProjectRepositoryError(
                `A file already exists at "${validation.file.path}".`,
                409,
              );
            }

            const now = new Date().toISOString();
            const parsedOld = fileDocSchema.parse(latestOldSnap.data());
            const nextDoc = fileDocSchema.parse({
              ...parsedOld,
              id: nextId,
              path: validation.file.path,
              contentType: validation.file.contentType,
              storagePath: nextStoragePath,
              storageBackend: copied.storageBackend,
              updatedAt: now,
            });

            tx.set(txNextRef, nextDoc);
            tx.delete(txOldRef);
            tx.set(projectRef, { updatedAt: now }, { merge: true });
            return { movedDoc: nextDoc, oldStoragePath: parsedOld.storagePath };
          },
        });

        await deleteProjectBlob({
          db: blobDb,
          bucket,
          projectId,
          storagePath: committed.oldStoragePath,
        }).catch(() => undefined);
        return committed.movedDoc;
      } catch (err) {
        await deleteProjectBlob({
          db: blobDb,
          bucket,
          projectId,
          storagePath: nextStoragePath,
        }).catch(() => undefined);
        throw toProjectRepositoryError(err) ?? err;
      }
    },
  );
}

export async function deleteProjectFile(
  projectId: string,
  user: UserDoc,
  fileId: string,
): Promise<{ storageUsed: number; projectTotalBytes: number }> {
  const { db, blobDb, bucket } = await requireFileStorageInfra();
  const txDb = db as unknown as ProjectTransactionDb;

  const deleted = await runProjectMutationTransaction({
    db: txDb,
    projectId,
    uid: user.uid,
    action: 'modified by deleting files',
    createError: (message, status) => new ProjectRepositoryError(message, status),
    mutate: async ({ tx, projectRef }) => {
      const docRef = projectRef.collection('files').doc(fileId);
      const [snap, allFilesSnap] = await Promise.all([
        tx.get(docRef),
        tx.get(projectRef.collection('files')),
      ]);
      if (!snap.exists) {
        throw new ProjectRepositoryError('File not found.', 404);
      }

      const file = fileDocSchema.parse(snap.data());
      const now = new Date().toISOString();
      const projectTotalBytes = allFilesSnap.docs.reduce((sum, doc) => {
        if (doc.id === fileId) return sum;
        return sum + ((doc.data() as { sizeBytes?: number }).sizeBytes ?? 0);
      }, 0);

      tx.delete(docRef);
      tx.set(
        projectRef,
        {
          totalBytes: projectTotalBytes,
          updatedAt: now,
        },
        { merge: true },
      );

      return { storagePath: file.storagePath, projectTotalBytes };
    },
  });

  await deleteProjectBlob({
    db: blobDb,
    bucket,
    projectId,
    storagePath: deleted.storagePath,
  }).catch(() => undefined);
  const storageUsed = await recalculateUserStorageUsed(user.uid);
  return {
    storageUsed,
    projectTotalBytes: deleted.projectTotalBytes,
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
  const { db, bucket } = await requireFileStorageInfra();
  if (!bucket) {
    throw new ProjectRepositoryError(
      'Direct Firebase Storage staging is unavailable without a Storage bucket. Upload files up to 3.75 MB (max 700 KB per file) directly instead.',
      503,
    );
  }
  const txDb = db as unknown as ProjectTransactionDb;

  return withProjectMutationLease(
    {
      db: txDb,
      projectId,
      uid: user.uid,
      action: 'updated with staged uploads',
      createError: (message, status) => new ProjectRepositoryError(message, status),
    },
    async (lease) => {
      lease.assertActive();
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

      const stagedRef = getAdminStorage()
        ?.bucket(bucket.name ?? '')
        .file(normalizedStoragePath);
      if (!stagedRef) {
        throw new ProjectRepositoryError('Firebase Storage bucket is unavailable.', 503);
      }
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

        lease.assertActive();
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
    },
  );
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
  const db = requireFirestoreDb();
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
