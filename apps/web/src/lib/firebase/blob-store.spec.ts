import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertFirestoreProjectQuota,
  BlobStoreError,
  buildBlobDocId,
  copyProjectBlob,
  deleteDeploymentBlobs,
  deleteProjectBlob,
  deleteProjectBlobs,
  getDeploymentBlob,
  getProjectBlob,
  isBucketAvailable,
  isMissingBucketError,
  MAX_FIRESTORE_BLOB_BYTES,
  MAX_FIRESTORE_DEPLOYMENT_FILES,
  MAX_FIRESTORE_DEPLOYMENT_TOTAL_BYTES,
  MAX_FIRESTORE_PROJECT_TOTAL_BYTES,
  projectBlobExists,
  putDeploymentBlobs,
  putProjectBlob,
  resetBlobStoreCacheForTests,
  resolveStorageBackend,
  type BlobBucket,
  type BlobCollectionRef,
  type BlobDb,
  type BlobDocRef,
  type BlobWriteBatch,
} from './blob-store';

class MemoryDocRef implements BlobDocRef {
  constructor(
    private readonly docs: Map<string, Record<string, unknown>>,
    readonly path: string,
  ) {}

  get id(): string {
    return this.path.split('/').pop() ?? this.path;
  }

  async get() {
    const raw = this.docs.get(this.path);
    return {
      id: this.id,
      exists: raw !== undefined,
      data: () => (raw ? structuredClone(raw) : undefined),
    };
  }

  async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
    if (options?.merge) {
      const existing = this.docs.get(this.path) ?? {};
      this.docs.set(this.path, { ...existing, ...structuredClone(data) });
    } else {
      this.docs.set(this.path, structuredClone(data));
    }
  }

  async delete() {
    this.docs.delete(this.path);
  }

  collection(name: string): BlobCollectionRef {
    return new MemoryCollectionRef(this.docs, `${this.path}/${name}`);
  }
}

class MemoryCollectionRef implements BlobCollectionRef {
  constructor(
    private readonly docs: Map<string, Record<string, unknown>>,
    private readonly prefix: string,
  ) {}

  doc(id = `auto_${Math.random().toString(36).slice(2)}`): BlobDocRef {
    return new MemoryDocRef(this.docs, `${this.prefix}/${id}`);
  }

  private matchingDocs() {
    const slashPrefix = `${this.prefix}/`;
    const list: Array<{ id: string; ref: BlobDocRef; data(): Record<string, unknown> }> = [];
    for (const [key, value] of this.docs.entries()) {
      if (!key.startsWith(slashPrefix)) {
        continue;
      }
      const rest = key.slice(slashPrefix.length);
      if (rest.includes('/')) {
        continue;
      }
      list.push({
        id: rest,
        ref: new MemoryDocRef(this.docs, key),
        data: () => structuredClone(value),
      });
    }
    return list;
  }

  async get() {
    const docs = this.matchingDocs();
    return {
      empty: docs.length === 0,
      size: docs.length,
      docs,
    };
  }

  limit(n: number) {
    return {
      get: async () => {
        const docs = this.matchingDocs().slice(0, n);
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
        };
      },
    };
  }
}

class MemoryBlobDb implements BlobDb {
  readonly docs = new Map<string, Record<string, unknown>>();
  batchCommitCount = 0;

  collection(name: string): BlobCollectionRef {
    return new MemoryCollectionRef(this.docs, name);
  }

  batch(): BlobWriteBatch {
    const ops: Array<() => Promise<void>> = [];
    return {
      set: (ref, data, options) => {
        ops.push(async () => {
          await ref.set(data, options);
        });
      },
      delete: (ref) => {
        ops.push(async () => {
          await ref.delete();
        });
      },
      commit: async () => {
        this.batchCommitCount += 1;
        for (const op of ops) {
          await op();
        }
      },
    };
  }
}

function createFakeBucket(options?: {
  name?: string;
  exists?: boolean | Error;
  saveError?: Error;
}): { bucket: BlobBucket; objects: Map<string, Buffer>; existsSpy: ReturnType<typeof vi.fn> } {
  const objects = new Map<string, Buffer>();
  const existsSpy = vi.fn(async (): Promise<[boolean]> => {
    if (options?.exists instanceof Error) {
      throw options.exists;
    }
    return [options?.exists ?? true];
  });

  const bucket: BlobBucket = {
    name: options?.name ?? 'test-bucket.firebasestorage.app',
    exists: existsSpy,
    file: (path: string) => ({
      save: async (data: Buffer | string) => {
        if (options?.saveError) {
          throw options.saveError;
        }
        objects.set(path, Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'));
      },
      download: async () => {
        const found = objects.get(path);
        if (!found) {
          throw Object.assign(new Error(`No such object: ${path}`), { code: 404 });
        }
        return [found];
      },
      exists: async () => [objects.has(path)],
      delete: async () => {
        objects.delete(path);
      },
      copy: async () => {
        throw new Error('not needed');
      },
    }),
    deleteFiles: async ({ prefix }) => {
      for (const key of objects.keys()) {
        if (!prefix || key.startsWith(prefix)) {
          objects.delete(key);
        }
      }
    },
  };

  return { bucket, objects, existsSpy };
}

describe('Firestore blob-store fallback and safeguards', () => {
  beforeEach(() => {
    resetBlobStoreCacheForTests();
  });

  it('detects missing GCS bucket errors and caches unavailability across probes', async () => {
    const missingErr = Object.assign(new Error('The specified bucket does not exist.'), {
      code: 404,
    });
    expect(isMissingBucketError(missingErr)).toBe(true);

    const { bucket, existsSpy } = createFakeBucket({ exists: missingErr });
    expect(await isBucketAvailable(bucket, { now: 1000 })).toBe(false);
    expect(await isBucketAvailable(bucket, { now: 2000 })).toBe(false);
    expect(existsSpy).toHaveBeenCalledTimes(1);

    const resolved = await resolveStorageBackend({ bucket: () => bucket }, 'missing-bucket');
    expect(resolved.mode).toBe('firestore');
    expect(resolved.bucket).toBeNull();
  });

  it('uses GCS when bucket exists and falls back to Firestore when storage is absent', async () => {
    const db = new MemoryBlobDb();
    const { bucket, objects } = createFakeBucket({ exists: true });

    const gcsRes = await putProjectBlob({
      db,
      bucket,
      projectId: 'proj_1',
      storagePath: 'users/u1/projects/proj_1/v/v1/index.html',
      content: Buffer.from('<h1>GCS</h1>', 'utf8'),
      contentType: 'text/html',
    });
    expect(gcsRes.storageBackend).toBe('gcs');
    expect(objects.has('users/u1/projects/proj_1/v/v1/index.html')).toBe(true);
    expect(db.docs.size).toBe(0);

    const fsRes = await putProjectBlob({
      db,
      bucket: null,
      projectId: 'proj_2',
      storagePath: 'users/u1/projects/proj_2/v/v1/index.html',
      content: Buffer.from('<h1>FS</h1>', 'utf8'),
      contentType: 'text/html',
    });
    expect(fsRes.storageBackend).toBe('firestore');
    expect(db.docs.size).toBe(1);
  });

  it('falls back seamlessly if bucket save throws The specified bucket does not exist', async () => {
    const db = new MemoryBlobDb();
    const missingErr = Object.assign(new Error('The specified bucket does not exist.'), {
      code: 404,
    });
    const { bucket } = createFakeBucket({ exists: true, saveError: missingErr });

    const result = await putProjectBlob({
      db,
      bucket,
      projectId: 'proj_1',
      storagePath: 'users/u1/projects/proj_1/v/v1/app.js',
      content: Buffer.from('console.log("hi");', 'utf8'),
      contentType: 'application/javascript',
    });

    expect(result.storageBackend).toBe('firestore');
    expect(await isBucketAvailable(bucket)).toBe(false);

    const readBack = await getProjectBlob({
      db,
      bucket,
      projectId: 'proj_1',
      storagePath: 'users/u1/projects/proj_1/v/v1/app.js',
      preferredBackend: 'firestore',
    });
    expect(readBack?.content.toString('utf8')).toBe('console.log("hi");');
    expect(readBack?.storageBackend).toBe('firestore');
  });

  it('encodes UTF-8 text compactly and preserves binary PNG bytes via base64', async () => {
    const db = new MemoryBlobDb();
    const htmlPath = 'users/u1/projects/proj_1/v/v1/index.html';
    const pngPath = 'users/u1/projects/proj_1/v/v1/logo.png';
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);

    await putProjectBlob({
      db,
      bucket: null,
      projectId: 'proj_1',
      storagePath: htmlPath,
      content: Buffer.from('<!doctype html><title>Test</title>', 'utf8'),
      contentType: 'text/html',
    });
    await putProjectBlob({
      db,
      bucket: null,
      projectId: 'proj_1',
      storagePath: pngPath,
      content: pngBytes,
      contentType: 'image/png',
    });

    const htmlDoc = db.docs.get(`projects/proj_1/blobs/${buildBlobDocId(htmlPath)}`);
    const pngDoc = db.docs.get(`projects/proj_1/blobs/${buildBlobDocId(pngPath)}`);
    expect(htmlDoc?.encoding).toBe('utf8');
    expect(pngDoc?.encoding).toBe('base64');

    const downloadedPng = await getProjectBlob({
      db,
      bucket: null,
      projectId: 'proj_1',
      storagePath: pngPath,
      preferredBackend: 'firestore',
    });
    expect(downloadedPng?.content.equals(pngBytes)).toBe(true);
    expect(
      await projectBlobExists({ db, bucket: null, projectId: 'proj_1', storagePath: pngPath }),
    ).toBe(true);

    await deleteProjectBlob({ db, bucket: null, projectId: 'proj_1', storagePath: pngPath });
    expect(
      await projectBlobExists({ db, bucket: null, projectId: 'proj_1', storagePath: pngPath }),
    ).toBe(false);
  });

  it('enforces the 700 KB per-file ceiling and 4 MB / 100-file quotas', async () => {
    const db = new MemoryBlobDb();
    const oversized = Buffer.alloc(MAX_FIRESTORE_BLOB_BYTES + 1, 0x61);

    await expect(
      putProjectBlob({
        db,
        bucket: null,
        projectId: 'proj_1',
        storagePath: 'users/u1/projects/proj_1/v/v1/big.js',
        content: oversized,
        contentType: 'application/javascript',
      }),
    ).rejects.toMatchObject({ status: 413 });

    expect(() => assertFirestoreProjectQuota(MAX_FIRESTORE_PROJECT_TOTAL_BYTES + 1)).toThrowError(
      BlobStoreError,
    );

    const tooManyFiles = Array.from({ length: MAX_FIRESTORE_DEPLOYMENT_FILES + 1 }, (_, i) => ({
      storagePath: `sites/demo/v1/f${i}.txt`,
      relativePath: `f${i}.txt`,
      content: Buffer.from('ok', 'utf8'),
      contentType: 'text/plain',
    }));

    await expect(
      putDeploymentBlobs({
        db,
        bucket: null,
        deploymentId: 'dep_too_many',
        projectId: 'proj_1',
        files: tooManyFiles,
      }),
    ).rejects.toMatchObject({ status: 413 });

    const chunkSize = 600 * 1024;
    const filesOver4Mb = Array.from({ length: 7 }, (_, i) => ({
      storagePath: `sites/demo/v1/chunk_${i}.bin`,
      relativePath: `chunk_${i}.bin`,
      content: Buffer.alloc(chunkSize, i + 1),
      contentType: 'application/octet-stream',
    }));
    expect(chunkSize * 7).toBeGreaterThan(MAX_FIRESTORE_DEPLOYMENT_TOTAL_BYTES);

    await expect(
      putDeploymentBlobs({
        db,
        bucket: null,
        deploymentId: 'dep_too_big',
        projectId: 'proj_1',
        files: filesOver4Mb,
      }),
    ).rejects.toMatchObject({ status: 413 });
  });

  it('stores, reads, copies, and cleans up project and deployment blobs in batches', async () => {
    const db = new MemoryBlobDb();

    await putProjectBlob({
      db,
      bucket: null,
      projectId: 'proj_src',
      storagePath: 'users/u1/projects/proj_src/v/v1/index.html',
      content: Buffer.from('<h1>Copy me</h1>', 'utf8'),
      contentType: 'text/html',
    });

    const copied = await copyProjectBlob({
      db,
      bucket: null,
      sourceProjectId: 'proj_src',
      sourceStoragePath: 'users/u1/projects/proj_src/v/v1/index.html',
      sourceBackend: 'firestore',
      targetProjectId: 'proj_dst',
      targetStoragePath: 'users/u1/projects/proj_dst/v/v1/index.html',
      contentType: 'text/html',
    });
    expect(copied?.storageBackend).toBe('firestore');

    const depRes = await putDeploymentBlobs({
      db,
      bucket: null,
      deploymentId: 'dep_1',
      projectId: 'proj_dst',
      files: [
        {
          storagePath: 'sites/demo/v1/index.html',
          relativePath: 'index.html',
          content: Buffer.from('<h1>Live</h1>', 'utf8'),
          contentType: 'text/html',
        },
      ],
    });
    expect(depRes.storageBackend).toBe('firestore');

    const served = await getDeploymentBlob({
      db,
      bucket: null,
      deploymentId: 'dep_1',
      storagePath: 'sites/demo/v1/index.html',
      preferredBackend: 'firestore',
    });
    expect(served?.content.toString('utf8')).toBe('<h1>Live</h1>');

    expect(await deleteDeploymentBlobs(db, 'dep_1')).toBe(1);
    expect(await deleteProjectBlobs(db, 'proj_src')).toBe(1);
    expect(await deleteProjectBlobs(db, 'proj_dst')).toBe(1);
    expect(db.docs.size).toBe(0);
  });
});
