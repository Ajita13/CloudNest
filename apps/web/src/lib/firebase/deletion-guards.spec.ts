import { createHmac } from 'node:crypto';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialBuilderDocument } from '@/lib/builder/defaults';
import type {
  DeploymentDoc,
  DomainDoc,
  FileDoc,
  ProjectDoc,
  UserDoc,
} from '@/lib/schemas/firestore';

type StoreMap = Map<string, Record<string, unknown>>;

function cloneRecord(value: Record<string, unknown>): Record<string, unknown> {
  return structuredClone(value);
}

class InMemoryDocRef {
  constructor(
    private readonly store: StoreMap,
    readonly path: string,
    private readonly onMutate?: (path: string) => void,
  ) {}

  get id(): string {
    return this.path.split('/').pop() ?? this.path;
  }

  collection(name: string): InMemoryCollectionRef {
    return new InMemoryCollectionRef(this.store, `${this.path}/${name}`, this.onMutate);
  }

  async get() {
    const raw = this.store.get(this.path);
    return {
      id: this.id,
      exists: raw !== undefined,
      ref: this,
      data: () => (raw ? cloneRecord(raw) : undefined),
    };
  }

  async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
    if (options?.merge && this.store.has(this.path)) {
      const prev = this.store.get(this.path)!;
      this.store.set(this.path, { ...prev, ...cloneRecord(data) });
    } else {
      this.store.set(this.path, cloneRecord(data));
    }
    this.onMutate?.(this.path);
  }

  async delete() {
    this.store.delete(this.path);
    this.onMutate?.(this.path);
  }

  async listCollections(): Promise<InMemoryCollectionRef[]> {
    const prefix = `${this.path}/`;
    const childCollections = new Set<string>();
    for (const key of this.store.keys()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      const colName = rest.split('/')[0];
      if (colName) childCollections.add(colName);
    }
    return Array.from(childCollections).map(
      (colName) => new InMemoryCollectionRef(this.store, `${this.path}/${colName}`, this.onMutate),
    );
  }
}

class InMemoryCollectionRef {
  constructor(
    private readonly store: StoreMap,
    private readonly basePath: string,
    private readonly onMutate?: (path: string) => void,
  ) {}

  doc(id: string): InMemoryDocRef {
    return new InMemoryDocRef(this.store, `${this.basePath}/${id}`, this.onMutate);
  }

  async listDocuments(): Promise<InMemoryDocRef[]> {
    const docs = await this.get();
    return docs.docs.map((d) => d.ref);
  }

  where(field: string, op: '==' | '!=', value: unknown) {
    return this.buildQuery([{ field, op, value }]);
  }

  private buildQuery(filters: Array<{ field: string; op: '==' | '!='; value: unknown }>) {
    return {
      where: (field: string, op: '==' | '!=', value: unknown) =>
        this.buildQuery([...filters, { field, op, value }]),
      get: async () => {
        const all = await this.get();
        const filtered = all.docs.filter((d) => {
          const data = d.data() ?? {};
          return filters.every(({ field, op, value }) => {
            const actual = field.split('.').reduce<unknown>((acc, part) => {
              if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
                return (acc as Record<string, unknown>)[part];
              }
              return undefined;
            }, data);
            return op === '==' ? actual === value : actual !== value;
          });
        });
        return { size: filtered.length, docs: filtered };
      },
    };
  }

  async get() {
    const prefix = `${this.basePath}/`;
    const docs: Array<{
      id: string;
      exists: boolean;
      ref: InMemoryDocRef;
      data: () => Record<string, unknown> | undefined;
    }> = [];

    for (const [key, val] of this.store.entries()) {
      if (!key.startsWith(prefix)) continue;
      const tail = key.slice(prefix.length);
      if (tail.includes('/')) continue;
      const ref = new InMemoryDocRef(this.store, key, this.onMutate);
      docs.push({
        id: tail,
        exists: true,
        ref,
        data: () => cloneRecord(val),
      });
    }

    return { size: docs.length, docs };
  }
}

class InMemoryFirestore {
  readonly store: StoreMap = new Map();
  private readonly docVersions = new Map<string, number>();

  private bumpVersion = (path: string) => {
    this.docVersions.set(path, (this.docVersions.get(path) ?? 0) + 1);
  };

  collection(name: string): InMemoryCollectionRef {
    return new InMemoryCollectionRef(this.store, name, this.bumpVersion);
  }

  batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      set: (ref: InMemoryDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) => {
        ops.push(() => ref.set(data, options));
      },
      delete: (ref: InMemoryDocRef) => {
        ops.push(() => ref.delete());
      },
      commit: async () => {
        for (const op of ops) {
          await op();
        }
      },
    };
  }

  async runTransaction<T>(
    fn: (tx: {
      get: (
        target:
          | InMemoryDocRef
          | {
              get: () => Promise<{
                size: number;
                docs: Array<{
                  id: string;
                  exists: boolean;
                  ref: InMemoryDocRef;
                  data: () => Record<string, unknown> | undefined;
                }>;
              }>;
            },
      ) => Promise<unknown>;
      set: (
        ref: InMemoryDocRef,
        data: Record<string, unknown>,
        options?: { merge?: boolean },
      ) => void;
      delete: (ref: InMemoryDocRef) => void;
    }) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const readVersions = new Map<string, number>();
      const writes: Array<() => Promise<void>> = [];

      const tx = {
        get: async (
          target:
            | InMemoryDocRef
            | {
                get: () => Promise<{
                  size: number;
                  docs: Array<{
                    id: string;
                    exists: boolean;
                    ref: InMemoryDocRef;
                    data: () => Record<string, unknown> | undefined;
                  }>;
                }>;
              },
        ) => {
          if (target instanceof InMemoryDocRef) {
            if (!readVersions.has(target.path)) {
              readVersions.set(target.path, this.docVersions.get(target.path) ?? 0);
            }
            return target.get();
          }
          const snap = await target.get();
          for (const doc of snap.docs) {
            if (!readVersions.has(doc.ref.path)) {
              readVersions.set(doc.ref.path, this.docVersions.get(doc.ref.path) ?? 0);
            }
          }
          return snap;
        },
        set: (
          ref: InMemoryDocRef,
          data: Record<string, unknown>,
          options?: { merge?: boolean },
        ) => {
          writes.push(() => ref.set(data, options));
        },
        delete: (ref: InMemoryDocRef) => {
          writes.push(() => ref.delete());
        },
      };

      const result = await fn(tx);

      if (mockState.onBeforeTxCommit && writes.length > 0) {
        await mockState.onBeforeTxCommit();
      }

      const conflicted = Array.from(readVersions.entries()).some(
        ([path, ver]) => (this.docVersions.get(path) ?? 0) !== ver,
      );
      if (conflicted) {
        continue;
      }

      for (const writeOp of writes) {
        await writeOp();
      }
      return result;
    }

    throw new Error('Transaction aborted after maximum retry attempts.');
  }

  async recursiveDelete(docRef: InMemoryDocRef) {
    const prefix = `${docRef.path}/`;
    for (const key of Array.from(this.store.keys())) {
      if (key === docRef.path || key.startsWith(prefix)) {
        this.store.delete(key);
        this.bumpVersion(key);
      }
    }
  }
}

interface InMemoryBucketFile {
  name: string;
  exists: () => Promise<[boolean]>;
  getMetadata: () => Promise<Array<{ size: string }>>;
  download: () => Promise<[Buffer]>;
  save: (buffer: Buffer, opts?: { contentType?: string }) => Promise<void>;
  copy: (dest: InMemoryBucketFile) => Promise<void>;
  delete: (options?: { ignoreNotFound?: boolean }) => Promise<void>;
}

class InMemoryBucket {
  readonly name = 'test-bucket';
  readonly objects = new Map<string, { buffer: Buffer; contentType: string }>();

  async exists(): Promise<[boolean]> {
    if (mockState.simulateMissingBucket) {
      const err = new Error('The specified bucket does not exist.') as Error & { code?: number };
      err.code = 404;
      throw err;
    }
    return [true];
  }

  file(path: string): InMemoryBucketFile {
    return {
      name: path,
      exists: async () => {
        if (mockState.simulateMissingBucket) {
          const err = new Error('The specified bucket does not exist.') as Error & {
            code?: number;
          };
          err.code = 404;
          throw err;
        }
        return [this.objects.has(path)] as [boolean];
      },
      getMetadata: async () => {
        const entry = this.objects.get(path);
        return [{ size: String(entry?.buffer.byteLength ?? 0) }];
      },
      download: async () => {
        if (mockState.simulateMissingBucket) {
          const err = new Error('The specified bucket does not exist.') as Error & {
            code?: number;
          };
          err.code = 404;
          throw err;
        }
        const entry = this.objects.get(path);
        if (!entry) throw new Error(`Missing object ${path}`);
        return [Buffer.from(entry.buffer)];
      },
      save: async (buffer: Buffer, opts?: { contentType?: string }) => {
        if (mockState.simulateMissingBucket) {
          const err = new Error('The specified bucket does not exist.') as Error & {
            code?: number;
          };
          err.code = 404;
          throw err;
        }
        this.objects.set(path, {
          buffer: Buffer.from(buffer),
          contentType: opts?.contentType ?? 'application/octet-stream',
        });
        await mockState.onStorageSave?.(path);
      },
      copy: async (dest: InMemoryBucketFile) => {
        const entry = this.objects.get(path);
        if (!entry) throw new Error(`Missing source object ${path}`);
        await dest.save(entry.buffer, { contentType: entry.contentType });
      },
      delete: async (options?: { ignoreNotFound?: boolean }) => {
        if (mockState.failFileDeletePaths.has(path)) {
          const err = new Error(`Simulated GCS 500 deleting ${path}`) as Error & { code?: number };
          err.code = 500;
          throw err;
        }
        if (!this.objects.has(path) && !options?.ignoreNotFound) {
          const err = new Error(`No such object: ${path}`) as Error & { code?: number };
          err.code = 404;
          throw err;
        }
        if (mockState.throwNotFoundOnDeletePaths.has(path)) {
          const err = new Error(`No such object: ${path}`) as Error & { code?: number };
          err.code = 404;
          throw err;
        }
        this.objects.delete(path);
      },
    };
  }

  async deleteFiles({ prefix }: { prefix: string }) {
    if (mockState.simulateMissingBucket) {
      const err = new Error('The specified bucket does not exist.') as Error & { code?: number };
      err.code = 404;
      throw err;
    }
    if (mockState.failDeletePrefixes.has(prefix)) {
      const err = new Error(`Simulated GCS outage for prefix ${prefix}`) as Error & {
        code?: number;
      };
      err.code = 503;
      throw err;
    }
    for (const key of Array.from(this.objects.keys())) {
      if (key.startsWith(prefix)) {
        this.objects.delete(key);
      }
    }
  }

  async getFiles({ prefix }: { prefix: string }): Promise<[InMemoryBucketFile[]]> {
    if (mockState.simulateMissingBucket) {
      const err = new Error('The specified bucket does not exist.') as Error & { code?: number };
      err.code = 404;
      throw err;
    }
    const matches = Array.from(this.objects.keys())
      .filter((key) => key.startsWith(prefix))
      .map((key) => this.file(key));
    return [matches];
  }
}

const mockState = vi.hoisted(() => ({
  db: null as unknown as InMemoryFirestore,
  bucket: null as unknown as InMemoryBucket,
  user: null as unknown as UserDoc,
  zipFetcherCalled: 0,
  zipBuffer: Buffer.alloc(0) as Buffer,
  simulateMissingBucket: false,
  onBeforeTxCommit: null as null | (() => Promise<void> | void),
  onStorageSave: null as null | ((path: string) => Promise<void> | void),
  onGitHubFetch: null as null | (() => Promise<void> | void),
  failDeletePrefixes: new Set<string>(),
  failFileDeletePaths: new Set<string>(),
  throwNotFoundOnDeletePaths: new Set<string>(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => mockState.db,
  getAdminStorage: () => ({
    bucket: () => mockState.bucket,
  }),
  getAdminAuth: () => ({
    deleteUser: async () => undefined,
  }),
}));

vi.mock('@/lib/firebase/session', () => ({
  getAuthenticatedUser: async () => mockState.user,
}));

vi.mock('@/lib/domains/dns', async () => {
  const actual = await vi.importActual<typeof import('@/lib/domains/dns')>('@/lib/domains/dns');
  return {
    ...actual,
    verifyDomainDnsRecords: async () => ({
      verificationStatus: 'verified' as const,
      sslStatus: 'active' as const,
      details: ['Mocked DNS TXT and A/CNAME verified'],
    }),
  };
});

vi.mock('@/lib/github/client', () => ({
  getDecryptedGitHubToken: async () => 'gho_mock_token',
  fetchGitHubRepoZipball: async () => {
    mockState.zipFetcherCalled += 1;
    await mockState.onGitHubFetch?.();
    return mockState.zipBuffer;
  },
}));

vi.mock('@/lib/crypto/env-vars', () => ({
  encryptEnvValue: (plain: string) => ({
    encryptedValue: Buffer.from(plain, 'utf8').toString('base64'),
    iv: 'mock-iv',
    authTag: 'mock-tag',
    maskedPreview: '****',
  }),
  decryptEnvValue: (payload: { encryptedValue: string }) =>
    Buffer.from(payload.encryptedValue, 'base64').toString('utf8'),
}));

import { POST as rollbackRoute } from '@/app/api/deployments/[id]/rollback/route';
import { POST as domainsCreateRoute } from '@/app/api/domains/route';
import { POST as domainVerifyRoute } from '@/app/api/domains/verify/route';
import {
  DELETE as domainDeleteRoute,
  PATCH as domainPatchRoute,
} from '@/app/api/domains/[domainId]/route';
import { POST as githubImportRoute } from '@/app/api/github/import/route';
import { DELETE as projectDeleteRoute } from '@/app/api/projects/[id]/route';
import { PUT as builderSaveRoute } from '@/app/api/projects/[id]/builder/route';
import { POST as builderExportRoute } from '@/app/api/projects/[id]/builder/export/route';
import { POST as envCreateRoute } from '@/app/api/projects/[id]/env/route';
import { DELETE as envDeleteRoute } from '@/app/api/projects/[id]/env/[varId]/route';
import { POST as fileCreateRoute } from '@/app/api/projects/[id]/files/route';
import { POST as fileUploadRoute } from '@/app/api/projects/[id]/files/upload/route';
import {
  DELETE as fileDeleteRoute,
  PATCH as filePatchRoute,
} from '@/app/api/projects/[id]/files/[fileId]/route';
import { POST as githubWebhookRoute } from '@/app/api/webhooks/github/route';
import {
  deleteCustomDomain,
  verifyCustomDomain,
  setPrimaryProjectDomain,
  addCustomDomainToProject,
} from '@/lib/firebase/domains';
import {
  deleteProjectEnvVar,
  listProjectEnvVars,
  upsertProjectEnvVar,
} from '@/lib/firebase/env-vars';
import {
  deleteProjectFile,
  ingestStagedProjectFile,
  listProjectFiles,
  renameOrMoveProjectFile,
  saveProjectFileContent,
  uploadProjectFiles,
} from '@/lib/firebase/files';
import { fileIdFromPath, readProjectFile } from '@/lib/firebase/files';
import {
  deployProject,
  rollbackToDeployment,
  serveLiveSiteAsset,
} from '@/lib/firebase/deployments';
import { resetBlobStoreCacheForTests } from '@/lib/firebase/blob-store';
import {
  acquireProjectMutationLease,
  executeSafeProjectDeletion,
  releaseProjectMutationLease,
  renewProjectMutationLease,
  withProjectMutationLease,
  type CleanupBucket,
  type CleanupDb,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import {
  deleteProjectForOwner,
  ProjectRepositoryError,
  updateProjectForOwner,
} from '@/lib/firebase/projects';

async function buildSampleZipBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('acme-site-main/index.html', '<!doctype html><html><body>Hello</body></html>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

function seedProjectFixture(status: ProjectDoc['status'] = 'deleting') {
  const now = '2026-12-05T10:00:00.000Z';
  const db = mockState.db;
  const uid = 'user_1';
  const projectId = 'proj_1';
  const slug = 'acme-site';

  const userDoc: UserDoc = {
    uid,
    email: 'owner@cloudnest.dev',
    name: 'Owner',
    photoURL: null,
    plan: 'pro',
    storageUsed: 120,
    defaultTheme: 'dark',
    accentColor: 'rose',
    notifications: {
      deploySuccess: true,
      deployFailed: true,
      domainVerified: true,
      weeklyDigest: false,
    },
    onboardingCompleted: true,
    limits: {
      maxProjects: 25,
      maxStorageBytes: 5 * 1024 * 1024 * 1024,
      maxCustomDomains: 10,
    },
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
  mockState.user = userDoc;
  db.store.set(`users/${uid}`, userDoc as unknown as Record<string, unknown>);

  const projectDoc: ProjectDoc = {
    id: projectId,
    ownerId: uid,
    name: 'Acme Site',
    slug,
    description: 'Test project',
    sourceType: 'builder',
    framework: 'static',
    templateId: null,
    status,
    activeDeploymentId: status === 'live' ? 'dep_live' : null,
    latestDeploymentId: 'dep_live',
    liveUrl: `https://cloudnest.app/s/${slug}`,
    thumbnailUrl: null,
    totalBytes: 42,
    githubRepo: {
      owner: 'octo',
      repo: 'acme-site',
      branch: 'main',
      rootDir: '/',
      autoDeploy: true,
      lastSyncedSha: 'abc1234',
    },
    builderState: null,
    aiBlueprint: null,
    deletingStartedAt: status === 'deleting' ? now : null,
    publishedAt: status === 'live' ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  db.store.set(`projects/${projectId}`, projectDoc as unknown as Record<string, unknown>);
  if (status !== 'deleting') {
    db.store.set(`slugs/${slug}`, { slug, projectId, ownerId: uid, createdAt: now });
  }

  const oldDeployment: DeploymentDoc = {
    id: 'dep_prev',
    projectId,
    ownerId: uid,
    version: 1,
    sourceType: 'builder',
    commitSha: null,
    commitMessage: 'Initial release',
    status: 'superseded',
    storagePrefix: `sites/${slug}/v1`,
    entryFile: 'index.html',
    fileCount: 1,
    totalBytes: 42,
    buildDurationMs: 120,
    logs: [],
    errorMessage: null,
    isActive: false,
    createdAt: now,
    finishedAt: now,
  };
  const liveDeployment: DeploymentDoc = {
    ...oldDeployment,
    id: 'dep_live',
    version: 2,
    status: 'live',
    storagePrefix: `sites/${slug}/v2`,
    isActive: true,
  };
  db.store.set('deployments/dep_prev', oldDeployment as unknown as Record<string, unknown>);
  db.store.set('deployments/dep_live', liveDeployment as unknown as Record<string, unknown>);

  const fileDoc: FileDoc = {
    id: 'file_index',
    projectId,
    deploymentId: null,
    ownerId: uid,
    path: 'index.html',
    contentType: 'text/html; charset=utf-8',
    sizeBytes: 42,
    sha256: 'deadbeef',
    storagePath: `users/${uid}/projects/${projectId}/index.html`,
    publicUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  db.store.set(
    `projects/${projectId}/files/file_index`,
    fileDoc as unknown as Record<string, unknown>,
  );
  mockState.bucket.objects.set(fileDoc.storagePath, {
    buffer: Buffer.from('<h1>Hi</h1>', 'utf8'),
    contentType: fileDoc.contentType,
  });

  db.store.set(`projects/${projectId}/envVars/env_api_key`, {
    id: 'env_api_key',
    projectId,
    ownerId: uid,
    key: 'API_KEY',
    encryptedValue: Buffer.from('secret', 'utf8').toString('base64'),
    iv: 'mock-iv',
    authTag: 'mock-tag',
    maskedPreview: '****',
    target: 'all',
    createdAt: now,
    updatedAt: now,
  });

  const subDomain: DomainDoc = {
    id: `${slug}.cloudnest.app`,
    projectId,
    ownerId: uid,
    type: 'subdomain',
    slug,
    verificationStatus: 'verified',
    verificationToken: 'token-sub',
    dnsTarget: 'cname.vercel-dns.com',
    sslStatus: 'active',
    isPrimary: true,
    lastCheckedAt: now,
    verifiedAt: now,
    createdAt: now,
  };
  const customDomain: DomainDoc = {
    id: 'app.example.com',
    projectId,
    ownerId: uid,
    type: 'custom',
    slug: null,
    verificationStatus: 'verified',
    verificationToken: 'token-custom',
    dnsTarget: 'cname.vercel-dns.com',
    sslStatus: 'active',
    isPrimary: false,
    lastCheckedAt: now,
    verifiedAt: now,
    createdAt: now,
  };
  db.store.set(`domains/${subDomain.id}`, subDomain as unknown as Record<string, unknown>);
  db.store.set(`domains/${customDomain.id}`, customDomain as unknown as Record<string, unknown>);
  db.store.set(`app_runtime/${projectId}/records/r1`, { name: 'patient_1' });
}

describe('Step 1 backend deletion-state guards (HTTP 409 Conflict)', () => {
  beforeEach(async () => {
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = 'test-bucket';
    process.env.NEXT_PUBLIC_ROOT_DOMAIN = 'cloudnest.app';
    process.env.GITHUB_WEBHOOK_SECRET = 'test-webhook-secret-123';
    mockState.db = new InMemoryFirestore();
    mockState.bucket = new InMemoryBucket();
    mockState.zipFetcherCalled = 0;
    mockState.zipBuffer = await buildSampleZipBuffer();
    mockState.simulateMissingBucket = false;
    resetBlobStoreCacheForTests();
    mockState.onBeforeTxCommit = null;
    mockState.onStorageSave = null;
    mockState.onGitHubFetch = null;
    mockState.failDeletePrefixes.clear();
    mockState.failFileDeletePaths.clear();
    mockState.throwNotFoundOnDeletePaths.clear();
  });

  it('rejects rollbackToDeployment and POST /api/deployments/[id]/rollback for deleting projects', async () => {
    seedProjectFixture('deleting');

    await expect(rollbackToDeployment('dep_prev', 'user_1')).rejects.toMatchObject({
      status: 409,
    });

    const res = await rollbackRoute(
      new Request('http://localhost/api/deployments/dep_prev/rollback', { method: 'POST' }),
      {
        params: { id: 'dep_prev' },
      },
    );
    expect(res.status).toBe(409);

    const projectAfter = mockState.db.store.get('projects/proj_1');
    expect(projectAfter?.status).toBe('deleting');
    expect(projectAfter?.activeDeploymentId).toBeNull();
  });

  it('rejects builder save and export API routes for deleting projects without mutating state or files', async () => {
    seedProjectFixture('deleting');
    const builderDoc = createInitialBuilderDocument('Acme Site');

    const saveRes = await builderSaveRoute(
      new Request('http://localhost/api/projects/proj_1/builder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builderDoc),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(saveRes.status).toBe(409);

    const exportRes = await builderExportRoute(
      new Request('http://localhost/api/projects/proj_1/builder/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builderDoc),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(exportRes.status).toBe(409);

    expect(mockState.db.store.get('projects/proj_1')?.builderState).toBeNull();
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/styles.css')).toBe(false);
  });

  it('rejects file and env-var create, update, delete and upload mutations while keeping reads available', async () => {
    seedProjectFixture('deleting');

    // Direct library mutation checks (409)
    await expect(
      uploadProjectFiles('proj_1', mockState.user, [
        { relativePath: 'about.html', buffer: Buffer.from('<p>About</p>') },
      ]),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      saveProjectFileContent('proj_1', mockState.user, 'file_index', '<h1>Changed</h1>'),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      renameOrMoveProjectFile('proj_1', 'user_1', 'file_index', 'home.html'),
    ).rejects.toMatchObject({ status: 409 });

    await expect(deleteProjectFile('proj_1', mockState.user, 'file_index')).rejects.toMatchObject({
      status: 409,
    });

    await expect(
      ingestStagedProjectFile(
        'proj_1',
        mockState.user,
        'users/user_1/staging/proj_1/about.html',
        'about.html',
      ),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      upsertProjectEnvVar('proj_1', 'user_1', { key: 'NEW_SECRET', value: '123' }),
    ).rejects.toMatchObject({ status: 409 });

    await expect(deleteProjectEnvVar('proj_1', 'user_1', 'env_api_key')).rejects.toMatchObject({
      status: 409,
    });

    // API route checks (409)
    const createFileRes = await fileCreateRoute(
      new Request('http://localhost/api/projects/proj_1/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: 'about.html', content: '<p>Hi</p>' }),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(createFileRes.status).toBe(409);

    const stagedUploadRes = await fileUploadRoute(
      new Request('http://localhost/api/projects/proj_1/files/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storageObjectPath: 'users/user_1/staging/proj_1/about.html',
          fileName: 'about.html',
        }),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(stagedUploadRes.status).toBe(409);

    const patchFileRes = await filePatchRoute(
      new Request('http://localhost/api/projects/proj_1/files/file_index', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '<h1>Overwrite</h1>' }),
      }),
      { params: { id: 'proj_1', fileId: 'file_index' } },
    );
    expect(patchFileRes.status).toBe(409);

    const deleteFileRes = await fileDeleteRoute(
      new Request('http://localhost/api/projects/proj_1/files/file_index', { method: 'DELETE' }),
      { params: { id: 'proj_1', fileId: 'file_index' } },
    );
    expect(deleteFileRes.status).toBe(409);

    const envCreateRes = await envCreateRoute(
      new Request('http://localhost/api/projects/proj_1/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'TOKEN', value: 'abc' }),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(envCreateRes.status).toBe(409);

    const envDeleteRes = await envDeleteRoute(
      new Request('http://localhost/api/projects/proj_1/env/env_api_key', { method: 'DELETE' }),
      { params: { id: 'proj_1', varId: 'env_api_key' } },
    );
    expect(envDeleteRes.status).toBe(409);

    // Non-mutating reads remain intact and untouched data persists prior to cleanup
    expect((await listProjectFiles('proj_1', mockState.user)).files).toHaveLength(1);
    expect(await listProjectEnvVars('proj_1', 'user_1')).toHaveLength(1);
    expect(mockState.db.store.has('projects/proj_1/files/file_index')).toBe(true);
    expect(mockState.db.store.has('projects/proj_1/envVars/env_api_key')).toBe(true);
  });

  it('prevents GitHub imports and push webhooks from writing to deleting projects', async () => {
    seedProjectFixture('deleting');

    const importRes = await githubImportRoute(
      new Request('http://localhost/api/github/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: 'proj_1',
          owner: 'octo',
          repo: 'acme-site',
          branch: 'main',
          outputDir: '/',
          deployImmediately: false,
        }),
      }),
    );
    expect(importRes.status).toBe(409);

    const rawWebhookBody = JSON.stringify({
      ref: 'refs/heads/main',
      repository: { full_name: 'octo/acme-site' },
      head_commit: { id: 'ff00aa11', message: 'Push commit' },
    });
    const sig = `sha256=${createHmac('sha256', 'test-webhook-secret-123')
      .update(rawWebhookBody)
      .digest('hex')}`;

    const webhookRes = await githubWebhookRoute(
      new Request('http://localhost/api/webhooks/github', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-github-event': 'push',
          'x-hub-signature-256': sig,
        },
        body: rawWebhookBody,
      }),
    );
    expect(webhookRes.status).toBe(409);
    expect(mockState.zipFetcherCalled).toBe(0);
    expect(
      (mockState.db.store.get('projects/proj_1')?.githubRepo as { lastSyncedSha?: string })
        ?.lastSyncedSha,
    ).toBe('abc1234');
  });

  it('rejects domain attach, verify, primary switch and delete mutations for deleting projects', async () => {
    seedProjectFixture('deleting');

    await expect(
      addCustomDomainToProject(mockState.user, 'proj_1', 'new.example.com'),
    ).rejects.toMatchObject({ status: 409 });
    await expect(verifyCustomDomain('user_1', 'app.example.com')).rejects.toMatchObject({
      status: 409,
    });
    await expect(setPrimaryProjectDomain('user_1', 'app.example.com')).rejects.toMatchObject({
      status: 409,
    });
    await expect(deleteCustomDomain('user_1', 'app.example.com')).rejects.toMatchObject({
      status: 409,
    });

    const addRes = await domainsCreateRoute(
      new Request('http://localhost/api/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: 'proj_1', hostname: 'new.example.com' }),
      }),
    );
    expect(addRes.status).toBe(409);

    const verifyRes = await domainVerifyRoute(
      new Request('http://localhost/api/domains/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domainId: 'app.example.com' }),
      }),
    );
    expect(verifyRes.status).toBe(409);

    const patchRes = await domainPatchRoute(
      new Request('http://localhost/api/domains/app.example.com', { method: 'PATCH' }),
      { params: { domainId: 'app.example.com' } },
    );
    expect(patchRes.status).toBe(409);

    const deleteRes = await domainDeleteRoute(
      new Request('http://localhost/api/domains/app.example.com', { method: 'DELETE' }),
      { params: { domainId: 'app.example.com' } },
    );
    expect(deleteRes.status).toBe(409);
  });

  it('preserves DELETE /api/projects/[id] retry cleanup for deleting projects', async () => {
    seedProjectFixture('deleting');

    const res = await projectDeleteRoute(
      new Request('http://localhost/api/projects/proj_1', { method: 'DELETE' }),
      { params: { id: 'proj_1' } },
    );
    expect(res.status).toBe(200);
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);
    expect(mockState.db.store.has('app_runtime/proj_1/records/r1')).toBe(false);
    expect(mockState.db.store.has('domains/app.example.com')).toBe(false);
    expect(mockState.db.store.has('deployments/dep_prev')).toBe(false);
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/index.html')).toBe(false);
  });

  it('continues allowing normal operations on draft and live projects', async () => {
    seedProjectFixture('live');
    const builderDoc = createInitialBuilderDocument('Acme Site');

    const saveRes = await builderSaveRoute(
      new Request('http://localhost/api/projects/proj_1/builder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builderDoc),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(saveRes.status).toBe(200);

    const exportRes = await builderExportRoute(
      new Request('http://localhost/api/projects/proj_1/builder/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builderDoc),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(exportRes.status).toBe(200);

    const filePatchRes = await filePatchRoute(
      new Request('http://localhost/api/projects/proj_1/files/file_index', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: '<h1>Updated live content</h1>' }),
      }),
      { params: { id: 'proj_1', fileId: 'file_index' } },
    );
    expect(filePatchRes.status).toBe(200);

    const envCreateRes = await envCreateRoute(
      new Request('http://localhost/api/projects/proj_1/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'PUBLIC_TOKEN', value: 'safe-value' }),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(envCreateRes.status).toBe(201);

    const addDomainRes = await domainsCreateRoute(
      new Request('http://localhost/api/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: 'proj_1', hostname: 'live.example.com' }),
      }),
    );
    expect(addDomainRes.status).toBe(201);

    const rollbackRes = await rollbackRoute(
      new Request('http://localhost/api/deployments/dep_prev/rollback', { method: 'POST' }),
      { params: { id: 'dep_prev' } },
    );
    expect(rollbackRes.status).toBe(200);
    expect(mockState.db.store.get('projects/proj_1')?.activeDeploymentId).toBe('dep_prev');

    const rawWebhookBody = JSON.stringify({
      ref: 'refs/heads/main',
      repository: { full_name: 'octo/acme-site' },
      head_commit: { id: 'ff00aa11', message: 'Live push commit' },
    });
    const sig = `sha256=${createHmac('sha256', 'test-webhook-secret-123')
      .update(rawWebhookBody)
      .digest('hex')}`;

    const webhookRes = await githubWebhookRoute(
      new Request('http://localhost/api/webhooks/github', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-github-event': 'push',
          'x-hub-signature-256': sig,
        },
        body: rawWebhookBody,
      }),
    );
    expect(webhookRes.status).toBe(200);
    expect(mockState.zipFetcherCalled).toBe(1);
  });

  it('eliminates concurrent mutation vs deletion races via transaction retries and conflict fences', async () => {
    // Helper triggering deletion Stage 1 once mid-operation without looping infinitely
    const triggerStage1DeletionOnce = () => {
      let triggered = false;
      return async () => {
        if (triggered) return;
        triggered = true;
        mockState.onBeforeTxCommit = null;
        await executeSafeProjectDeletion({
          db: mockState.db as unknown as CleanupDb,
          bucket: mockState.bucket as unknown as CleanupBucket,
          projectId: 'proj_1',
          uid: 'user_1',
          slug: 'acme-site',
          recalculateUserQuota: true,
        });
      };
    };

    // 1. Concurrent updateProjectForOwner vs deleteProjectForOwner
    seedProjectFixture('live');
    mockState.onBeforeTxCommit = triggerStage1DeletionOnce();
    const [updateResult, deleteResult] = await Promise.allSettled([
      updateProjectForOwner('proj_1', 'user_1', { name: 'Renamed Concurrently' }),
      deleteProjectForOwner('proj_1', 'user_1'),
    ]);
    expect(deleteResult.status).toBe('fulfilled');
    if (updateResult.status === 'rejected') {
      expect((updateResult.reason as { status?: number }).status).toBe(409);
    }
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);

    // 2. File upload racing with deletion right after Storage upload cleans up orphaned Storage file
    seedProjectFixture('live');
    mockState.onStorageSave = async () => {
      mockState.onStorageSave = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set(
          { status: 'deleting', activeDeploymentId: null, activeMutationLeases: {} },
          { merge: true },
        );
    };
    await expect(
      uploadProjectFiles('proj_1', mockState.user, [
        { relativePath: 'about.html', buffer: Buffer.from('<p>About</p>') },
      ]),
    ).rejects.toMatchObject({ status: 409 });
    expect(mockState.db.store.has('projects/proj_1/files/file_about')).toBe(false);
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/about.html')).toBe(false);

    // 3. Staged upload racing with deletion deletes both staged file and destination file on 409
    seedProjectFixture('live');
    mockState.bucket.objects.set('users/user_1/staging/proj_1/staged.html', {
      buffer: Buffer.from('<h1>Staged</h1>'),
      contentType: 'text/html',
    });
    mockState.onStorageSave = async (path) => {
      if (path.endsWith('/staged.html')) {
        mockState.onStorageSave = null;
        await mockState.db
          .collection('projects')
          .doc('proj_1')
          .set(
            { status: 'deleting', activeDeploymentId: null, activeMutationLeases: {} },
            { merge: true },
          );
      }
    };
    await expect(
      ingestStagedProjectFile(
        'proj_1',
        mockState.user,
        'users/user_1/staging/proj_1/staged.html',
        'staged.html',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(mockState.bucket.objects.has('users/user_1/staging/proj_1/staged.html')).toBe(false);
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/staged.html')).toBe(false);

    // 4. Builder save racing inside transaction retries, observes deleting, rejects 409
    seedProjectFixture('live');
    const builderDoc = createInitialBuilderDocument('Acme Site');
    let builderRaced = false;
    mockState.onBeforeTxCommit = async () => {
      if (builderRaced) return;
      builderRaced = true;
      mockState.onBeforeTxCommit = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
    };
    const builderRaceRes = await builderSaveRoute(
      new Request('http://localhost/api/projects/proj_1/builder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(builderDoc),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(builderRaceRes.status).toBe(409);
    expect(mockState.db.store.get('projects/proj_1')?.builderState).toBeNull();

    // 5. Env-var update racing inside transaction retries, observes deleting, rejects 409
    seedProjectFixture('live');
    let envRaced = false;
    mockState.onBeforeTxCommit = async () => {
      if (envRaced) return;
      envRaced = true;
      mockState.onBeforeTxCommit = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
    };
    const envRaceRes = await envCreateRoute(
      new Request('http://localhost/api/projects/proj_1/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'RACE_SECRET', value: 'v1' }),
      }),
      { params: { id: 'proj_1' } },
    );
    expect(envRaceRes.status).toBe(409);
    expect(Array.from(mockState.db.store.keys()).some((k) => k.includes('RACE_SECRET'))).toBe(
      false,
    );
    expect((await listProjectEnvVars('proj_1', 'user_1')).length).toBe(1);

    // 6. GitHub import racing while downloading repo zipball rejects 409 with zero file writes
    seedProjectFixture('live');
    mockState.onGitHubFetch = async () => {
      mockState.onGitHubFetch = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
    };
    const ghImportRaceRes = await githubImportRoute(
      new Request('http://localhost/api/github/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: 'proj_1',
          owner: 'octo',
          repo: 'new-repo',
          branch: 'develop',
          outputDir: '/',
          deployImmediately: false,
        }),
      }),
    );
    expect(ghImportRaceRes.status).toBe(409);
    expect((mockState.db.store.get('projects/proj_1')?.githubRepo as { repo?: string })?.repo).toBe(
      'acme-site',
    );

    // 7. Domain mutation racing inside transaction rejects 409 with no domain created
    seedProjectFixture('live');
    let domainRaced = false;
    mockState.onBeforeTxCommit = async () => {
      if (domainRaced) return;
      domainRaced = true;
      mockState.onBeforeTxCommit = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
    };
    const domainRaceRes = await domainsCreateRoute(
      new Request('http://localhost/api/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: 'proj_1', hostname: 'raced.example.com' }),
      }),
    );
    expect(domainRaceRes.status).toBe(409);
    expect(mockState.db.store.has('domains/raced.example.com')).toBe(false);

    // 8. Rollback and deployProject racing with deletion never restore live or leave v3 Storage artifacts
    seedProjectFixture('live');
    let rollbackRaced = false;
    mockState.onBeforeTxCommit = async () => {
      if (rollbackRaced) return;
      rollbackRaced = true;
      mockState.onBeforeTxCommit = null;
      await mockState.db
        .collection('projects')
        .doc('proj_1')
        .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
    };
    const rollbackRaceRes = await rollbackRoute(
      new Request('http://localhost/api/deployments/dep_prev/rollback', { method: 'POST' }),
      { params: { id: 'dep_prev' } },
    );
    expect(rollbackRaceRes.status).toBe(409);
    expect(mockState.db.store.get('projects/proj_1')?.status).toBe('deleting');
    expect(mockState.db.store.get('projects/proj_1')?.activeDeploymentId).toBeNull();

    // deployProject mid-snapshot-upload racing with deletion cleans up sites/acme-site/v3/* and transient deployment doc
    seedProjectFixture('live');
    mockState.onStorageSave = async (path) => {
      if (path.startsWith('sites/acme-site/v3/')) {
        mockState.onStorageSave = null;
        await mockState.db
          .collection('projects')
          .doc('proj_1')
          .set(
            { status: 'deleting', activeDeploymentId: null, activeMutationLeases: {} },
            { merge: true },
          );
      }
    };
    await expect(deployProject(mockState.user, { projectId: 'proj_1' })).rejects.toMatchObject({
      status: 409,
    });
    expect(mockState.db.store.get('projects/proj_1')?.status).toBe('deleting');
    expect(
      Array.from(mockState.bucket.objects.keys()).some((k) => k.startsWith('sites/acme-site/v3/')),
    ).toBe(false);
  });

  it('uses immutable versioned Storage paths so updates never overwrite prior objects before commit and clean up safely', async () => {
    seedProjectFixture('live');
    const originalStoragePath = 'users/user_1/projects/proj_1/index.html';
    expect(mockState.bucket.objects.get(originalStoragePath)?.buffer.toString('utf8')).toBe(
      '<h1>Hi</h1>',
    );

    // Case 1: While uploading new version in saveProjectFileContent, prior object is NEVER overwritten,
    // and if metadata commit fails with 409, the new object is deleted while prior object stays intact.
    let savedNewPath: string | null = null;
    mockState.onStorageSave = async (path) => {
      savedNewPath = path;
      mockState.onStorageSave = null;
      // Prior object MUST still hold untouched original bytes right after upload!
      expect(mockState.bucket.objects.get(originalStoragePath)?.buffer.toString('utf8')).toBe(
        '<h1>Hi</h1>',
      );
      expect(path).not.toBe(originalStoragePath);
      expect(path.startsWith('users/user_1/projects/proj_1/v/')).toBe(true);

      // Simulate deletion marking status='deleting' concurrently right before metadata commit
      let editRaced = false;
      mockState.onBeforeTxCommit = async () => {
        if (editRaced) return;
        editRaced = true;
        mockState.onBeforeTxCommit = null;
        await mockState.db
          .collection('projects')
          .doc('proj_1')
          .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });
      };
    };

    await expect(
      saveProjectFileContent('proj_1', mockState.user, 'file_index', '<h1>Corrupted Race</h1>'),
    ).rejects.toMatchObject({ status: 409 });

    expect(savedNewPath).toBeTruthy();
    expect(mockState.bucket.objects.has(savedNewPath!)).toBe(false);
    expect(mockState.bucket.objects.get(originalStoragePath)?.buffer.toString('utf8')).toBe(
      '<h1>Hi</h1>',
    );
    expect(
      (mockState.db.store.get('projects/proj_1/files/file_index') as { storagePath?: string })
        ?.storagePath,
    ).toBe(originalStoragePath);

    // Case 2: Successful update on live project writes to a new immutable Storage path, preserves file.id,
    // updates metadata, and deletes the old Storage object AFTER commit succeeds.
    seedProjectFixture('live');
    savedNewPath = null;
    mockState.onStorageSave = async (path) => {
      savedNewPath = path;
      mockState.onStorageSave = null;
    };
    const saved = await saveProjectFileContent(
      'proj_1',
      mockState.user,
      'file_index',
      '<h1>Clean New Version</h1>',
    );
    expect(saved.file.id).toBe('file_index');
    expect(saved.file.storagePath).toBe(savedNewPath);
    expect(saved.file.storagePath).not.toBe(originalStoragePath);
    expect(mockState.bucket.objects.has(originalStoragePath)).toBe(false);
    expect(mockState.bucket.objects.get(saved.file.storagePath)?.buffer.toString('utf8')).toBe(
      '<h1>Clean New Version</h1>',
    );

    const readBack = await readProjectFile('proj_1', 'user_1', 'file_index');
    expect(readBack.textContent).toBe('<h1>Clean New Version</h1>');

    // Case 3: Overwriting an existing relative path via uploadProjectFiles uses a fresh versioned path
    // and deletes superseded Storage path afterward, while keeping deterministic fileId unchanged.
    const uploadInitial = await uploadProjectFiles('proj_1', mockState.user, [
      { relativePath: 'about.html', buffer: Buffer.from('<h1>About v1</h1>') },
    ]);
    const expectedAboutId = fileIdFromPath('about.html');
    expect(uploadInitial.uploaded[0]?.id).toBe(expectedAboutId);
    const aboutV1Path = uploadInitial.uploaded[0]!.storagePath;

    const uploadOverwrite = await uploadProjectFiles('proj_1', mockState.user, [
      { relativePath: 'about.html', buffer: Buffer.from('<h1>About v2</h1>') },
    ]);
    expect(uploadOverwrite.uploaded[0]?.id).toBe(expectedAboutId);
    const overwritePath = uploadOverwrite.uploaded[0]!.storagePath;
    expect(overwritePath).not.toBe(aboutV1Path);
    expect(mockState.bucket.objects.has(aboutV1Path)).toBe(false);
    expect(mockState.bucket.objects.get(overwritePath)?.buffer.toString('utf8')).toBe(
      '<h1>About v2</h1>',
    );
  });

  it('reconciles orphaned Storage objects on DELETE retry, handles missing objects idempotently, preserves other projects, and keeps deleting state on Storage errors', async () => {
    seedProjectFixture('deleting');

    // Other project and user objects MUST NEVER be touched by proj_1 deletion
    mockState.bucket.objects.set('users/user_1/projects/proj_2/v/tag99/index.html', {
      buffer: Buffer.from('other project of same user'),
      contentType: 'text/html',
    });
    mockState.bucket.objects.set('users/user_2/projects/proj_9/index.html', {
      buffer: Buffer.from('other user project'),
      contentType: 'text/html',
    });
    mockState.bucket.objects.set('sites/other-slug/v1/index.html', {
      buffer: Buffer.from('other site bundle'),
      contentType: 'text/html',
    });

    // Inject orphaned uncommitted/late-arrived Storage objects for proj_1 across workspace, staging, and site prefixes
    mockState.bucket.objects.set('users/user_1/projects/proj_1/v/orphan_crash/app.js', {
      buffer: Buffer.from('crashed before commit'),
      contentType: 'application/javascript',
    });
    mockState.bucket.objects.set('users/user_1/staging/proj_1/late_staged.zip', {
      buffer: Buffer.from('abandoned staged zip'),
      contentType: 'application/zip',
    });
    mockState.bucket.objects.set('sites/acme-site/v1/index.html', {
      buffer: Buffer.from('old deployed snapshot'),
      contentType: 'text/html',
    });

    // Simulate Storage failure on first DELETE retry -> MUST preserve deleting project & metadata for retry!
    mockState.failDeletePrefixes.add('users/user_1/projects/proj_1/');
    const firstRetryRes = await projectDeleteRoute(
      new Request('http://localhost/api/projects/proj_1', { method: 'DELETE' }),
      { params: { id: 'proj_1' } },
    );
    expect(firstRetryRes.status).toBe(500);
    expect(mockState.db.store.has('projects/proj_1')).toBe(true);
    expect(mockState.db.store.get('projects/proj_1')?.status).toBe('deleting');
    expect(mockState.db.store.has('projects/proj_1/files/file_index')).toBe(true);
    expect(mockState.db.store.has('domains/app.example.com')).toBe(true);

    // Clear Storage failure + mark an explicit file path as missing (404) to verify idempotent handling
    mockState.failDeletePrefixes.clear();
    mockState.bucket.objects.delete('users/user_1/projects/proj_1/index.html');
    mockState.throwNotFoundOnDeletePaths.add('users/user_1/projects/proj_1/index.html');

    // Also test a late orphan object re-appearing only after deleteFiles sweep, verified via getFiles straggler pass
    const retryRes = await projectDeleteRoute(
      new Request('http://localhost/api/projects/proj_1', { method: 'DELETE' }),
      { params: { id: 'proj_1' } },
    );
    expect(retryRes.status).toBe(200);

    // Verify all proj_1 Storage prefixes & Firestore records are wiped
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);
    expect(mockState.db.store.has('projects/proj_1/files/file_index')).toBe(false);
    expect(mockState.db.store.has('projects/proj_1/envVars/env_api_key')).toBe(false);
    expect(mockState.db.store.has('app_runtime/proj_1/records/r1')).toBe(false);
    expect(
      Array.from(mockState.bucket.objects.keys()).some(
        (k) =>
          k.startsWith('users/user_1/projects/proj_1/') ||
          k.startsWith('users/user_1/staging/proj_1/') ||
          k.startsWith('sites/acme-site/'),
      ),
    ).toBe(false);

    // Verify other projects' & users' Storage objects remain untouched
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_2/v/tag99/index.html')).toBe(
      true,
    );
    expect(mockState.bucket.objects.has('users/user_2/projects/proj_9/index.html')).toBe(true);
    expect(mockState.bucket.objects.has('sites/other-slug/v1/index.html')).toBe(true);

    // Verify repeated direct executeSafeProjectDeletion retries on already-cleaned state are safe & idempotent
    mockState.throwNotFoundOnDeletePaths.clear();
    await expect(
      executeSafeProjectDeletion({
        db: mockState.db as unknown as CleanupDb,
        bucket: mockState.bucket as unknown as CleanupBucket,
        projectId: 'proj_1',
        uid: 'user_1',
        slug: 'acme-site',
        recalculateUserQuota: true,
      }),
    ).resolves.toBeUndefined();
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_2/v/tag99/index.html')).toBe(
      true,
    );
  });

  it('enforces lease ownership tokens, renews active leases on live projects, and blocks new/renewed leases once deleting', async () => {
    seedProjectFixture('live');
    const txDb = mockState.db as unknown as ProjectTransactionDb;
    const buildErr = (msg: string, status: number) => new ProjectRepositoryError(msg, status);

    const lease1 = await acquireProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      uid: 'user_1',
      action: 'uploaded files',
      ttlMs: 5_000,
      maxOperationMs: 20_000,
      createError: buildErr,
    });
    const lease2 = await acquireProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      uid: 'user_1',
      action: 'deployed',
      ttlMs: 5_000,
      maxOperationMs: 20_000,
      createError: buildErr,
    });

    // Wrong ownerToken cannot renew or release lease1
    await expect(
      renewProjectMutationLease({
        db: txDb,
        projectId: 'proj_1',
        leaseId: lease1.leaseId,
        ownerToken: 'tok_wrong_caller',
        action: 'uploaded files',
        createError: buildErr,
      }),
    ).rejects.toMatchObject({ status: 409 });

    await releaseProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      leaseId: lease1.leaseId,
      ownerToken: 'tok_wrong_caller',
    });
    const leasesAfterWrongRelease = mockState.db.store.get('projects/proj_1')
      ?.activeMutationLeases as Record<string, unknown> | undefined;
    expect(leasesAfterWrongRelease?.[lease1.leaseId]).toBeTruthy();

    // Valid renewal succeeds while project is live
    await expect(
      renewProjectMutationLease({
        db: txDb,
        projectId: 'proj_1',
        leaseId: lease1.leaseId,
        ownerToken: lease1.ownerToken,
        action: 'uploaded files',
        ttlMs: 5_000,
        createError: buildErr,
      }),
    ).resolves.toMatchObject({
      expiresAt: expect.any(String),
      hardDeadlineAt: lease1.hardDeadlineAt,
    });

    // Simulate deletion Stage 1 setting status='deleting' WITHOUT clearing activeMutationLeases
    await mockState.db
      .collection('projects')
      .doc('proj_1')
      .set({ status: 'deleting', activeDeploymentId: null }, { merge: true });

    // Acquisition of any new lease MUST fail 409 once deleting
    await expect(
      acquireProjectMutationLease({
        db: txDb,
        projectId: 'proj_1',
        uid: 'user_1',
        action: 'uploaded files',
        createError: buildErr,
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Renewal of an existing lease MUST fail 409 once deleting (cannot revive lease)
    await expect(
      renewProjectMutationLease({
        db: txDb,
        projectId: 'proj_1',
        leaseId: lease1.leaseId,
        ownerToken: lease1.ownerToken,
        action: 'uploaded files',
        createError: buildErr,
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Correct ownerToken releases ONLY lease1, preserving lease2
    await releaseProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      leaseId: lease1.leaseId,
      ownerToken: lease1.ownerToken,
    });
    const leasesAfterValidRelease = mockState.db.store.get('projects/proj_1')
      ?.activeMutationLeases as Record<string, unknown> | undefined;
    expect(leasesAfterValidRelease?.[lease1.leaseId]).toBeUndefined();
    expect(leasesAfterValidRelease?.[lease2.leaseId]).toBeTruthy();

    // Expired local lease cannot assertActive or continue writing
    seedProjectFixture('live');
    await expect(
      withProjectMutationLease(
        {
          db: txDb,
          projectId: 'proj_1',
          uid: 'user_1',
          action: 'uploaded files',
          ttlMs: 20,
          autoRenew: false,
          createError: buildErr,
        },
        async (lease) => {
          await new Promise((r) => setTimeout(r, 35));
          lease.assertActive();
        },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('drains active Storage mutation leases before Storage cleanup, preserves deleting state on drain timeout, and prevents delayed uploads from surviving retry', async () => {
    seedProjectFixture('live');
    const txDb = mockState.db as unknown as ProjectTransactionDb;
    const buildErr = (msg: string, status: number) => new ProjectRepositoryError(msg, status);

    // Acquire an active lease representing a streaming upload in progress
    const activeLease = await acquireProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      uid: 'user_1',
      action: 'uploaded files',
      ttlMs: 30_000,
      maxOperationMs: 60_000,
      createError: buildErr,
    });

    // Attempt 1: DELETE times out quickly while activeLease is still open -> preserves deleting state + active lease!
    await expect(
      executeSafeProjectDeletion({
        db: mockState.db as unknown as CleanupDb,
        bucket: mockState.bucket as unknown as CleanupBucket,
        projectId: 'proj_1',
        uid: 'user_1',
        slug: 'acme-site',
        createError: buildErr,
        drainOptions: {
          drainTimeoutMs: 40,
          pollIntervalMs: 15,
          expiredLeaseGraceMs: 50,
          postDrainGraceMs: 10,
        },
      }),
    ).rejects.toMatchObject({ status: 409 });

    const midProject = mockState.db.store.get('projects/proj_1');
    expect(midProject?.status).toBe('deleting');
    expect(mockState.db.store.has('slugs/acme-site')).toBe(false);
    expect(
      (midProject?.activeMutationLeases as Record<string, unknown> | undefined)?.[
        activeLease.leaseId
      ],
    ).toBeTruthy();
    // Existing Storage object must NOT have been wiped while lease was active!
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/index.html')).toBe(true);

    // Attempt 2: Deletion waits concurrently while delayed GCS write finishes, rejects commit (409), cleans orphan, and releases lease
    const delayedUploadPath = 'users/user_1/projects/proj_1/v/delayed_tag/late.js';
    const deletionRetryPromise = executeSafeProjectDeletion({
      db: mockState.db as unknown as CleanupDb,
      bucket: mockState.bucket as unknown as CleanupBucket,
      projectId: 'proj_1',
      uid: 'user_1',
      slug: 'acme-site',
      createError: buildErr,
      drainOptions: {
        drainTimeoutMs: 500,
        pollIntervalMs: 15,
        expiredLeaseGraceMs: 50,
        postDrainGraceMs: 25,
      },
    });

    // Simulate delayed upload writing bytes after deletion started, failing commit, and releasing its lease
    await new Promise((r) => setTimeout(r, 45));
    await mockState.bucket.file(delayedUploadPath).save(Buffer.from('console.log("late");'), {
      contentType: 'application/javascript',
    });
    // Even before commit cleanup, or if crashed right here, final Storage reconciliation catches delayedUploadPath once lease releases
    await releaseProjectMutationLease({
      db: txDb,
      projectId: 'proj_1',
      leaseId: activeLease.leaseId,
      ownerToken: activeLease.ownerToken,
    });

    await expect(deletionRetryPromise).resolves.toBeUndefined();
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);
    expect(mockState.bucket.objects.has(delayedUploadPath)).toBe(false);
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/index.html')).toBe(false);
  });

  it('respects post-expiry grace period for stalled leases and eventually reconciles expired dead-process leases', async () => {
    seedProjectFixture('deleting');

    // Inject a lease that expired 10ms ago (still inside 200ms expiredLeaseGraceMs window!)
    const expired10msAgo = new Date(Date.now() - 10).toISOString();
    await mockState.db
      .collection('projects')
      .doc('proj_1')
      .set(
        {
          activeMutationLeases: {
            lease_stalled: {
              leaseId: 'lease_stalled',
              ownerToken: 'tok_stalled',
              action: 'uploaded files',
              expiresAt: expired10msAgo,
            },
          },
        },
        { merge: true },
      );

    // With drainTimeoutMs=30ms < 200ms grace period, deletion refuses to drop Storage prematurely
    await expect(
      executeSafeProjectDeletion({
        db: mockState.db as unknown as CleanupDb,
        bucket: mockState.bucket as unknown as CleanupBucket,
        projectId: 'proj_1',
        uid: 'user_1',
        slug: 'acme-site',
        createError: (m, s) => new ProjectRepositoryError(m, s),
        drainOptions: {
          drainTimeoutMs: 30,
          pollIntervalMs: 10,
          expiredLeaseGraceMs: 200,
          postDrainGraceMs: 10,
        },
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(mockState.db.store.has('projects/proj_1')).toBe(true);

    // Once expired past expiredLeaseGraceMs (using 0ms grace or waiting out 200ms), retry clears crashed lease & completes
    await new Promise((r) => setTimeout(r, 210));
    await expect(
      executeSafeProjectDeletion({
        db: mockState.db as unknown as CleanupDb,
        bucket: mockState.bucket as unknown as CleanupBucket,
        projectId: 'proj_1',
        uid: 'user_1',
        slug: 'acme-site',
        createError: (m, s) => new ProjectRepositoryError(m, s),
        drainOptions: {
          drainTimeoutMs: 200,
          pollIntervalMs: 10,
          expiredLeaseGraceMs: 50,
          postDrainGraceMs: 10,
        },
      }),
    ).resolves.toBeUndefined();
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);
    expect(mockState.bucket.objects.has('users/user_1/projects/proj_1/index.html')).toBe(false);
  });

  it('deploys, serves, rolls back, and deletes cleanly in Firestore fallback mode when GCS bucket does not exist', async () => {
    seedProjectFixture('draft');
    mockState.db.store.delete('deployments/dep_prev');
    mockState.db.store.delete('deployments/dep_live');
    mockState.db.store.delete('projects/proj_1/files/file_index');
    mockState.bucket.objects.clear();
    mockState.simulateMissingBucket = true;
    resetBlobStoreCacheForTests();

    const upload1 = await uploadProjectFiles('proj_1', mockState.user, [
      {
        relativePath: 'index.html',
        buffer: Buffer.from('<!doctype html><html><body><h1>Version 1</h1></body></html>', 'utf8'),
      },
      {
        relativePath: 'styles.css',
        buffer: Buffer.from('body { color: crimson; }', 'utf8'),
      },
    ]);
    expect(upload1.uploaded).toHaveLength(2);
    expect(upload1.uploaded.every((f) => f.storageBackend === 'firestore')).toBe(true);

    const dep1 = await deployProject(mockState.user, {
      projectId: 'proj_1',
      commitMessage: 'Deploy v1',
    });
    expect(dep1.status).toBe('live');
    expect(dep1.storageBackend).toBe('firestore');
    expect(dep1.version).toBe(1);

    const servedHtmlV1 = await serveLiveSiteAsset('acme-site', []);
    expect(servedHtmlV1?.buffer.toString('utf8')).toContain('Version 1');
    const servedCss = await serveLiveSiteAsset('acme-site', ['styles.css']);
    expect(servedCss?.contentType).toContain('text/css');

    // Update file and deploy v2
    await saveProjectFileContent(
      'proj_1',
      mockState.user,
      fileIdFromPath('index.html'),
      '<!doctype html><html><body><h1>Version 2</h1></body></html>',
    );
    const dep2 = await deployProject(mockState.user, {
      projectId: 'proj_1',
      commitMessage: 'Deploy v2',
    });
    expect(dep2.status).toBe('live');
    expect(dep2.version).toBe(2);

    const servedHtmlV2 = await serveLiveSiteAsset('acme-site', []);
    expect(servedHtmlV2?.buffer.toString('utf8')).toContain('Version 2');

    // Roll back to v1 and confirm v1 is served again
    const rolledBack = await rollbackToDeployment(dep1.id, 'user_1');
    expect(rolledBack.version).toBe(1);
    const servedAfterRollback = await serveLiveSiteAsset('acme-site', []);
    expect(servedAfterRollback?.buffer.toString('utf8')).toContain('Version 1');

    // Delete project cleanly despite missing GCS bucket returning 404 on getFiles/deleteFiles
    await expect(deleteProjectForOwner('proj_1', 'user_1')).resolves.toBeUndefined();
    expect(mockState.db.store.has('projects/proj_1')).toBe(false);
    const remainingKeys = Array.from(mockState.db.store.keys()).filter(
      (k) =>
        k.startsWith('projects/proj_1/') ||
        k.startsWith(`deployments/${dep1.id}/`) ||
        k.startsWith(`deployments/${dep2.id}/`),
    );
    expect(remainingKeys).toEqual([]);
  });
});
