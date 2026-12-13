import { createHash } from 'node:crypto';

export const MAX_FIRESTORE_BLOB_BYTES = 700 * 1024; // 700 KB raw limit per file
export const MAX_FIRESTORE_DOC_SERIALIZED_BYTES = 950 * 1024; // Guardrail under Firestore 1 MiB limit
export const MAX_FIRESTORE_PROJECT_TOTAL_BYTES = 4 * 1024 * 1024; // 4 MB project quota in Firestore mode
export const MAX_FIRESTORE_DEPLOYMENT_TOTAL_BYTES = 4 * 1024 * 1024; // 4 MB deployment quota in Firestore mode
export const MAX_FIRESTORE_DEPLOYMENT_FILES = 100; // Cap per-deployment Firestore writes
export const DEFAULT_BUCKET_PROBE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const FIRESTORE_BLOB_BATCH_SIZE = 200;

export type BlobStorageBackend = 'gcs' | 's3' | 'firestore';

export class BlobStoreError extends Error {
  readonly status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'BlobStoreError';
    this.status = status;
  }
}

export interface BlobBucketFile {
  save(
    data: Buffer | string,
    options?: {
      contentType?: string;
      resumable?: boolean;
      metadata?: Record<string, unknown>;
    },
  ): Promise<unknown>;
  download(): Promise<[Buffer]>;
  exists(): Promise<[boolean]>;
  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown>;
  copy(destination: unknown): Promise<unknown>;
}

export interface BlobBucket {
  name?: string;
  readonly backendKind?: 'gcs' | 's3';
  exists(): Promise<[boolean]>;
  file(path: string): BlobBucketFile;
  deleteFiles(query: { prefix?: string }): Promise<unknown>;
}

function getBucketBackendKind(bucket: BlobBucket): 'gcs' | 's3' {
  return bucket.backendKind === 's3' ? 's3' : 'gcs';
}

export interface BlobDocSnapshot {
  exists: boolean;
  id?: string;
  data(): Record<string, unknown> | undefined;
}

export interface BlobDocRef {
  id: string;
  get(): Promise<BlobDocSnapshot>;
  set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<unknown>;
  delete(): Promise<unknown>;
  collection(name: string): BlobCollectionRef;
}

export interface BlobQuerySnapshot {
  empty?: boolean;
  size?: number;
  docs: Array<{
    id: string;
    ref: BlobDocRef;
    data(): Record<string, unknown>;
  }>;
}

export interface BlobCollectionRef {
  doc(id?: string): BlobDocRef;
  get(): Promise<BlobQuerySnapshot>;
  limit?(n: number): { get(): Promise<BlobQuerySnapshot> };
}

export interface BlobWriteBatch {
  set(ref: BlobDocRef, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
  delete(ref: BlobDocRef): unknown;
  commit(): Promise<unknown>;
}

export interface BlobDb {
  collection(name: string): BlobCollectionRef;
  batch?(): BlobWriteBatch;
}

export interface StorageLike {
  bucket(name: string): BlobBucket;
}

export interface ActiveBackendResolution {
  mode: BlobStorageBackend;
  bucket: BlobBucket | null;
}

interface BucketProbeCacheEntry {
  available: boolean;
  checkedAt: number;
}

const bucketProbeCache = new Map<string, BucketProbeCacheEntry>();

export function resetBlobStoreCacheForTests(): void {
  bucketProbeCache.clear();
}

export function buildBlobDocId(storagePath: string): string {
  const digest = createHash('sha256').update(storagePath).digest('hex').slice(0, 32);
  return `blob_${digest}`;
}

export function isMissingBucketError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const record = err as { code?: unknown; status?: unknown; message?: unknown };
  const message = typeof record.message === 'string' ? record.message : '';
  const code = record.code ?? record.status;

  if (/the specified bucket does not exist/i.test(message)) {
    return true;
  }
  if (/no such bucket/i.test(message) || /bucket.*not found/i.test(message)) {
    return true;
  }
  if (code === 404 && /bucket/i.test(message)) {
    return true;
  }

  return false;
}

export function isBlobNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const record = err as { code?: unknown; status?: unknown; message?: unknown };
  if (record.code === 404 || record.status === 404 || record.code === 'ENOENT') {
    return true;
  }
  const message = typeof record.message === 'string' ? record.message : '';
  return /not found|no such object|does not exist/i.test(message);
}

export function markBucketUnavailable(bucketName: string | undefined): void {
  const key = bucketName || '__default__';
  bucketProbeCache.set(key, {
    available: false,
    checkedAt: Date.now(),
  });
}

export function markBucketAvailable(bucketName: string | undefined): void {
  const key = bucketName || '__default__';
  bucketProbeCache.set(key, {
    available: true,
    checkedAt: Date.now(),
  });
}

export async function isBucketAvailable(
  bucket: BlobBucket | null | undefined,
  options?: { ttlMs?: number; now?: number },
): Promise<boolean> {
  if (!bucket) {
    return false;
  }

  const key = bucket.name || '__default__';
  const ttlMs = options?.ttlMs ?? DEFAULT_BUCKET_PROBE_TTL_MS;
  const now = options?.now ?? Date.now();
  const cached = bucketProbeCache.get(key);
  if (cached && now - cached.checkedAt < ttlMs) {
    return cached.available;
  }

  try {
    const [exists] = await bucket.exists();
    bucketProbeCache.set(key, { available: Boolean(exists), checkedAt: now });
    return Boolean(exists);
  } catch (err) {
    if (isMissingBucketError(err) || isBlobNotFoundError(err)) {
      bucketProbeCache.set(key, { available: false, checkedAt: now });
      return false;
    }
    throw err;
  }
}

export async function resolveStorageBackend(
  storage: StorageLike | null | undefined,
  bucketName: string | undefined,
  s3Bucket?: BlobBucket | null,
): Promise<ActiveBackendResolution> {
  if (s3Bucket && (await isBucketAvailable(s3Bucket))) {
    return { mode: 's3', bucket: s3Bucket };
  }

  if (!storage || !bucketName) {
    return { mode: 'firestore', bucket: null };
  }

  const bucket = storage.bucket(bucketName);
  const available = await isBucketAvailable(bucket);
  if (!available) {
    return { mode: 'firestore', bucket: null };
  }

  return { mode: 'gcs', bucket };
}

export function formatByteLimit(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export function assertFirestoreBlobSize(sizeBytes: number, fileLabel = 'File'): void {
  if (sizeBytes > MAX_FIRESTORE_BLOB_BYTES) {
    throw new BlobStoreError(
      `${fileLabel} exceeds the ${formatByteLimit(MAX_FIRESTORE_BLOB_BYTES)} per-file limit in free Firestore storage mode.`,
      413,
    );
  }
}

export function assertFirestoreProjectQuota(
  projectedTotalBytes: number,
  limitBytes = MAX_FIRESTORE_PROJECT_TOTAL_BYTES,
): void {
  if (projectedTotalBytes > limitBytes) {
    throw new BlobStoreError(
      `Project exceeds the ${formatByteLimit(limitBytes)} total storage limit in free Firestore storage mode.`,
      413,
    );
  }
}

export function assertFirestoreDeploymentQuota(fileCount: number, totalBytes: number): void {
  if (fileCount > MAX_FIRESTORE_DEPLOYMENT_FILES) {
    throw new BlobStoreError(
      `Deployment contains ${fileCount} files, exceeding the ${MAX_FIRESTORE_DEPLOYMENT_FILES}-file limit in free Firestore storage mode.`,
      413,
    );
  }
  if (totalBytes > MAX_FIRESTORE_DEPLOYMENT_TOTAL_BYTES) {
    throw new BlobStoreError(
      `Deployment bundle exceeds the ${formatByteLimit(MAX_FIRESTORE_DEPLOYMENT_TOTAL_BYTES)} size limit in free Firestore storage mode.`,
      413,
    );
  }
}

function shouldPreferUtf8Encoding(contentType: string, content: Buffer): boolean {
  const lower = contentType.toLowerCase();
  const textHint =
    lower.startsWith('text/') ||
    lower.includes('javascript') ||
    lower.includes('json') ||
    lower.includes('xml') ||
    lower.includes('svg');

  if (!textHint) {
    return false;
  }

  // Binary safety check: reject NUL bytes and verify lossless UTF-8 round-trip.
  if (content.includes(0)) {
    return false;
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const decoded = decoder.decode(content);
    return Buffer.from(decoded, 'utf8').equals(content);
  } catch {
    return false;
  }
}

export interface EncodedBlobDocData extends Record<string, unknown> {
  id: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  encoding: 'utf8' | 'base64';
  textContent?: string;
  base64Data?: string;
  updatedAt: string;
}

export function encodeFirestoreBlobDoc(params: {
  id: string;
  storagePath: string;
  content: Buffer;
  contentType: string;
  extraFields?: Record<string, unknown>;
  updatedAt?: string;
}): EncodedBlobDocData {
  assertFirestoreBlobSize(params.content.byteLength, params.storagePath);

  const updatedAt = params.updatedAt ?? new Date().toISOString();
  const base: Record<string, unknown> = {
    ...(params.extraFields ?? {}),
    id: params.id,
    storagePath: params.storagePath,
    contentType: params.contentType,
    sizeBytes: params.content.byteLength,
    updatedAt,
  };

  if (shouldPreferUtf8Encoding(params.contentType, params.content)) {
    base.encoding = 'utf8';
    base.textContent = params.content.toString('utf8');
  } else {
    base.encoding = 'base64';
    base.base64Data = params.content.toString('base64');
  }

  const serializedBytes = Buffer.byteLength(JSON.stringify(base), 'utf8');
  if (serializedBytes > MAX_FIRESTORE_DOC_SERIALIZED_BYTES) {
    throw new BlobStoreError(
      `Encoded Firestore document for ${params.storagePath} exceeds the safe Firestore document size ceiling.`,
      413,
    );
  }

  return base as EncodedBlobDocData;
}

export function decodeFirestoreBlobDoc(data: Record<string, unknown> | undefined): {
  content: Buffer;
  contentType: string;
  sizeBytes: number;
} | null {
  if (!data) {
    return null;
  }

  const encoding = data.encoding;
  const contentType =
    typeof data.contentType === 'string' && data.contentType.trim().length > 0
      ? data.contentType
      : 'application/octet-stream';

  let content: Buffer;
  if (encoding === 'utf8' && typeof data.textContent === 'string') {
    content = Buffer.from(data.textContent, 'utf8');
  } else if (encoding === 'base64' && typeof data.base64Data === 'string') {
    content = Buffer.from(data.base64Data, 'base64');
  } else {
    return null;
  }

  const sizeBytes =
    typeof data.sizeBytes === 'number' && Number.isFinite(data.sizeBytes)
      ? data.sizeBytes
      : content.byteLength;

  return { content, contentType, sizeBytes };
}

function getProjectBlobsCollection(db: BlobDb, projectId: string): BlobCollectionRef {
  return db.collection('projects').doc(projectId).collection('blobs');
}

function getDeploymentBlobsCollection(db: BlobDb, deploymentId: string): BlobCollectionRef {
  return db.collection('deployments').doc(deploymentId).collection('blobs');
}

export async function putProjectBlob(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  projectId: string;
  storagePath: string;
  content: Buffer;
  contentType: string;
}): Promise<{ storageBackend: BlobStorageBackend; sizeBytes: number }> {
  const { db, bucket, projectId, storagePath, content, contentType } = params;

  if (bucket && (await isBucketAvailable(bucket))) {
    try {
      await bucket.file(storagePath).save(content, {
        contentType,
        resumable: false,
      });
      return { storageBackend: getBucketBackendKind(bucket), sizeBytes: content.byteLength };
    } catch (err) {
      if (!isMissingBucketError(err)) {
        throw err;
      }
      markBucketUnavailable(bucket.name);
    }
  }

  const docId = buildBlobDocId(storagePath);
  const encoded = encodeFirestoreBlobDoc({
    id: docId,
    storagePath,
    content,
    contentType,
    extraFields: { projectId },
  });
  await getProjectBlobsCollection(db, projectId).doc(docId).set(encoded);
  return { storageBackend: 'firestore', sizeBytes: content.byteLength };
}

export async function getProjectBlob(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  projectId: string;
  storagePath: string;
  preferredBackend?: BlobStorageBackend;
}): Promise<{ content: Buffer; contentType?: string; storageBackend: BlobStorageBackend } | null> {
  const { db, bucket, projectId, storagePath, preferredBackend } = params;

  const readFromFirestore = async () => {
    const docId = buildBlobDocId(storagePath);
    const snap = await getProjectBlobsCollection(db, projectId).doc(docId).get();
    if (!snap.exists) {
      return null;
    }
    const decoded = decodeFirestoreBlobDoc(snap.data());
    if (!decoded) {
      return null;
    }
    return {
      content: decoded.content,
      contentType: decoded.contentType,
      storageBackend: 'firestore' as const,
    };
  };

  const readFromBucket = async () => {
    if (!bucket || !(await isBucketAvailable(bucket))) {
      return null;
    }
    try {
      const [content] = await bucket.file(storagePath).download();
      return { content, storageBackend: getBucketBackendKind(bucket) };
    } catch (err) {
      if (isMissingBucketError(err)) {
        markBucketUnavailable(bucket.name);
        return null;
      }
      if (isBlobNotFoundError(err)) {
        return null;
      }
      throw err;
    }
  };

  if (preferredBackend === 'firestore') {
    const fromFs = await readFromFirestore();
    if (fromFs) {
      return fromFs;
    }
    return readFromBucket();
  }

  const fromBucket = await readFromBucket();
  if (fromBucket) {
    return fromBucket;
  }
  return readFromFirestore();
}

export async function projectBlobExists(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  projectId: string;
  storagePath: string;
  preferredBackend?: BlobStorageBackend;
}): Promise<boolean> {
  const { db, bucket, projectId, storagePath, preferredBackend } = params;

  if (preferredBackend !== 'firestore' && bucket && (await isBucketAvailable(bucket))) {
    try {
      const [exists] = await bucket.file(storagePath).exists();
      if (exists) {
        return true;
      }
    } catch (err) {
      if (isMissingBucketError(err)) {
        markBucketUnavailable(bucket.name);
      } else {
        throw err;
      }
    }
  }

  const docId = buildBlobDocId(storagePath);
  const snap = await getProjectBlobsCollection(db, projectId).doc(docId).get();
  return snap.exists;
}

export async function deleteProjectBlob(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  projectId: string;
  storagePath: string;
}): Promise<void> {
  const { db, bucket, projectId, storagePath } = params;

  if (bucket && (await isBucketAvailable(bucket))) {
    try {
      await bucket.file(storagePath).delete({ ignoreNotFound: true });
    } catch (err) {
      if (isMissingBucketError(err)) {
        markBucketUnavailable(bucket.name);
      } else if (!isBlobNotFoundError(err)) {
        throw err;
      }
    }
  }

  const docId = buildBlobDocId(storagePath);
  await getProjectBlobsCollection(db, projectId)
    .doc(docId)
    .delete()
    .catch(() => {});
}

export async function copyProjectBlob(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  sourceProjectId: string;
  sourceStoragePath: string;
  sourceBackend?: BlobStorageBackend;
  targetProjectId: string;
  targetStoragePath: string;
  contentType: string;
}): Promise<{ storageBackend: BlobStorageBackend; sizeBytes: number } | null> {
  const loaded = await getProjectBlob({
    db: params.db,
    bucket: params.bucket,
    projectId: params.sourceProjectId,
    storagePath: params.sourceStoragePath,
    preferredBackend: params.sourceBackend,
  });

  if (!loaded) {
    return null;
  }

  return putProjectBlob({
    db: params.db,
    bucket: params.bucket,
    projectId: params.targetProjectId,
    storagePath: params.targetStoragePath,
    content: loaded.content,
    contentType: loaded.contentType ?? params.contentType,
  });
}

export interface DeploymentBlobInput {
  storagePath: string;
  relativePath: string;
  content: Buffer;
  contentType: string;
}

export async function putDeploymentBlobs(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  deploymentId: string;
  projectId: string;
  files: DeploymentBlobInput[];
}): Promise<{ storageBackend: BlobStorageBackend }> {
  const { db, bucket, deploymentId, projectId, files } = params;

  if (bucket && (await isBucketAvailable(bucket))) {
    try {
      const BATCH_SIZE = 20;
      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        const chunk = files.slice(i, i + BATCH_SIZE);
        await Promise.all(
          chunk.map((file) =>
            bucket.file(file.storagePath).save(file.content, {
              contentType: file.contentType,
              resumable: false,
              metadata: {
                cacheControl: file.relativePath.endsWith('.html')
                  ? 'public, max-age=60, stale-while-revalidate=300'
                  : 'public, max-age=31536000, immutable',
              },
            }),
          ),
        );
      }
      return { storageBackend: getBucketBackendKind(bucket) };
    } catch (err) {
      if (!isMissingBucketError(err)) {
        throw err;
      }
      markBucketUnavailable(bucket.name);
    }
  }

  const totalBytes = files.reduce((sum, file) => sum + file.content.byteLength, 0);
  assertFirestoreDeploymentQuota(files.length, totalBytes);

  const encodedDocs = files.map((file) => {
    const docId = buildBlobDocId(file.storagePath);
    const ref = getDeploymentBlobsCollection(db, deploymentId).doc(docId);
    const data = encodeFirestoreBlobDoc({
      id: docId,
      storagePath: file.storagePath,
      content: file.content,
      contentType: file.contentType,
      extraFields: {
        deploymentId,
        projectId,
        relativePath: file.relativePath,
      },
    });
    return { ref, data };
  });

  for (let i = 0; i < encodedDocs.length; i += FIRESTORE_BLOB_BATCH_SIZE) {
    const chunk = encodedDocs.slice(i, i + FIRESTORE_BLOB_BATCH_SIZE);
    if (typeof db.batch === 'function') {
      const batch = db.batch();
      for (const entry of chunk) {
        batch.set(entry.ref, entry.data);
      }
      await batch.commit();
    } else {
      await Promise.all(chunk.map((entry) => entry.ref.set(entry.data)));
    }
  }

  return { storageBackend: 'firestore' };
}

export async function getDeploymentBlob(params: {
  db: BlobDb;
  bucket: BlobBucket | null;
  deploymentId: string;
  storagePath: string;
  preferredBackend?: BlobStorageBackend;
}): Promise<{ content: Buffer; contentType?: string; storageBackend: BlobStorageBackend } | null> {
  const { db, bucket, deploymentId, storagePath, preferredBackend } = params;

  const readFromFirestore = async () => {
    const docId = buildBlobDocId(storagePath);
    const snap = await getDeploymentBlobsCollection(db, deploymentId).doc(docId).get();
    if (!snap.exists) {
      return null;
    }
    const decoded = decodeFirestoreBlobDoc(snap.data());
    if (!decoded) {
      return null;
    }
    return {
      content: decoded.content,
      contentType: decoded.contentType,
      storageBackend: 'firestore' as const,
    };
  };

  const readFromBucket = async () => {
    if (!bucket || !(await isBucketAvailable(bucket))) {
      return null;
    }
    try {
      const [content] = await bucket.file(storagePath).download();
      return { content, storageBackend: getBucketBackendKind(bucket) };
    } catch (err) {
      if (isMissingBucketError(err)) {
        markBucketUnavailable(bucket.name);
        return null;
      }
      if (isBlobNotFoundError(err)) {
        return null;
      }
      throw err;
    }
  };

  if (preferredBackend === 'firestore') {
    const fromFs = await readFromFirestore();
    if (fromFs) {
      return fromFs;
    }
    return null;
  }

  if (preferredBackend === 'gcs' || preferredBackend === 's3') {
    const fromBucket = await readFromBucket();
    if (fromBucket) {
      return fromBucket;
    }
    return readFromFirestore();
  }

  const fromBucket = await readFromBucket();
  if (fromBucket) {
    return fromBucket;
  }
  return readFromFirestore();
}

async function deleteAllCollectionDocs(db: BlobDb, collection: BlobCollectionRef): Promise<number> {
  let deleted = 0;

  while (true) {
    const query =
      typeof collection.limit === 'function'
        ? collection.limit(FIRESTORE_BLOB_BATCH_SIZE)
        : collection;
    const snap = await query.get();
    if (snap.docs.length === 0) {
      break;
    }

    if (typeof db.batch === 'function') {
      const batch = db.batch();
      for (const doc of snap.docs) {
        batch.delete(doc.ref);
      }
      await batch.commit();
    } else {
      await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
    }

    deleted += snap.docs.length;
    if (snap.docs.length < FIRESTORE_BLOB_BATCH_SIZE || typeof collection.limit !== 'function') {
      break;
    }
  }

  return deleted;
}

export async function deleteProjectBlobs(db: BlobDb, projectId: string): Promise<number> {
  return deleteAllCollectionDocs(db, getProjectBlobsCollection(db, projectId));
}

export async function deleteDeploymentBlobs(db: BlobDb, deploymentId: string): Promise<number> {
  return deleteAllCollectionDocs(db, getDeploymentBlobsCollection(db, deploymentId));
}
