import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDoc } from '@/lib/schemas/firestore';

type StoreMap = Map<string, Record<string, unknown>>;

const state = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
}));

class MemDocRef {
  constructor(
    private readonly store: StoreMap,
    readonly path: string,
  ) {}
  get id() {
    return this.path.split('/').pop() ?? this.path;
  }
  collection(name: string) {
    return new MemColRef(this.store, `${this.path}/${name}`);
  }
  async get() {
    const raw = this.store.get(this.path);
    return {
      id: this.id,
      exists: raw !== undefined,
      ref: this,
      data: () => (raw ? structuredClone(raw) : undefined),
    };
  }
  async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
    if (options?.merge && this.store.has(this.path)) {
      this.store.set(this.path, { ...this.store.get(this.path)!, ...structuredClone(data) });
    } else {
      this.store.set(this.path, structuredClone(data));
    }
  }
  async delete() {
    this.store.delete(this.path);
  }
}

class MemColRef {
  constructor(
    private readonly store: StoreMap,
    readonly prefix: string,
  ) {}
  doc(id?: string) {
    return new MemDocRef(this.store, `${this.prefix}/${id ?? 'auto'}`);
  }
  where(field: string, _op: string, value: unknown) {
    return {
      get: async () => {
        const docs = Array.from(this.store.entries())
          .filter(
            ([k, v]) =>
              k.startsWith(`${this.prefix}/`) &&
              !k.slice(this.prefix.length + 1).includes('/') &&
              v[field] === value,
          )
          .map(([path, v]) => ({
            id: path.split('/').pop() ?? path,
            exists: true,
            ref: new MemDocRef(this.store, path),
            data: () => structuredClone(v),
          }));
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    };
  }
  async get() {
    const docs = Array.from(this.store.entries())
      .filter(
        ([k]) => k.startsWith(`${this.prefix}/`) && !k.slice(this.prefix.length + 1).includes('/'),
      )
      .map(([path, v]) => ({
        id: path.split('/').pop() ?? path,
        exists: true,
        ref: new MemDocRef(this.store, path),
        data: () => structuredClone(v),
      }));
    return { docs, empty: docs.length === 0, size: docs.length };
  }
}

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: (name: string) => new MemColRef(state.docs, name),
    async runTransaction<T>(
      fn: (tx: {
        get: (r: MemDocRef) => ReturnType<MemDocRef['get']>;
        set: (r: MemDocRef, d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void>;
        delete: (r: MemDocRef) => Promise<void>;
      }) => Promise<T>,
    ): Promise<T> {
      return fn({
        get: (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        delete: (r) => r.delete(),
      });
    },
    batch: () => {
      const ops: Array<() => void> = [];
      return {
        set: (r: MemDocRef, d: Record<string, unknown>, o?: { merge?: boolean }) =>
          ops.push(() => void r.set(d, o)),
        delete: (r: MemDocRef) => ops.push(() => void r.delete()),
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
  }),
  getAdminStorage: () => null,
}));

import {
  createProjectForUser,
  deleteProjectForOwner,
  getProjectWorkspace,
  updateProjectForOwner,
} from '@/lib/firebase/projects';
import { getDeploymentForOwner, rollbackToDeployment } from '@/lib/firebase/deployments';
import { deleteProjectFile, readProjectFile } from '@/lib/firebase/files';
import { listProjectEnvVars } from '@/lib/firebase/env-vars';
import { validateProjectFile } from '@/lib/files/validation';

const OWNER_USER: UserDoc = {
  uid: 'owner_alice',
  name: 'Alice',
  email: 'alice@example.com',
  photoURL: null,
  defaultTheme: 'dark',
  accentColor: 'rose',
  notifications: {
    deploySuccess: true,
    deployFailed: true,
    domainVerified: true,
    weeklyDigest: false,
  },
  onboardingCompleted: true,
  plan: 'free',
  storageUsed: 0,
  limits: { maxProjects: 5, maxStorageBytes: 500 * 1024 * 1024, maxCustomDomains: 1 },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: '2026-01-01T00:00:00.000Z',
};

const INTRUDER_USER: UserDoc = {
  ...OWNER_USER,
  uid: 'intruder_bob',
  name: 'Bob',
  email: 'bob@example.com',
};

describe('Phase 2 Security: Strict Ownership, Anti-Spoofing & Path Traversal Isolation', () => {
  beforeEach(() => {
    state.docs.clear();
    state.docs.set('projects/proj_alice', {
      id: 'proj_alice',
      ownerId: OWNER_USER.uid,
      name: 'Alice Bistro',
      slug: 'alice-bistro',
      description: 'Private owner project',
      sourceType: 'blank',
      framework: 'static',
      templateId: null,
      githubRepo: null,
      builderState: null,
      aiBlueprint: null,
      activeDeploymentId: 'dep_alice_v1',
      latestDeploymentId: 'dep_alice_v1',
      status: 'live',
      liveUrl: '/s/alice-bistro',
      thumbnailUrl: null,
      totalBytes: 120,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      publishedAt: '2026-01-01T00:00:00.000Z',
    });
    state.docs.set('deployments/dep_alice_v1', {
      id: 'dep_alice_v1',
      projectId: 'proj_alice',
      ownerId: OWNER_USER.uid,
      version: 1,
      sourceType: 'blank',
      commitSha: null,
      commitMessage: 'v1',
      status: 'live',
      storagePrefix: 'sites/alice-bistro/v1',
      storageBackend: 'firestore',
      entryFile: 'index.html',
      fileCount: 1,
      totalBytes: 120,
      buildDurationMs: 100,
      logs: [],
      errorMessage: null,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      finishedAt: '2026-01-01T00:00:00.000Z',
    });
    state.docs.set('projects/proj_alice/files/file_1', {
      id: 'file_1',
      projectId: 'proj_alice',
      deploymentId: null,
      ownerId: OWNER_USER.uid,
      path: 'index.html',
      contentType: 'text/html; charset=utf-8',
      sizeBytes: 120,
      sha256: 'abc',
      storagePath: 'users/owner_alice/projects/proj_alice/index.html',
      storageBackend: 'firestore',
      publicUrl: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('denies cross-user reads, updates, deletes, file operations, env reads, and rollbacks', async () => {
    await expect(getProjectWorkspace('proj_alice', INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      updateProjectForOwner('proj_alice', INTRUDER_USER.uid, { name: 'Hijacked' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deleteProjectForOwner('proj_alice', INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(getDeploymentForOwner('dep_alice_v1', INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(rollbackToDeployment('dep_alice_v1', INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(readProjectFile('proj_alice', INTRUDER_USER.uid, 'file_1')).rejects.toMatchObject({
      status: 403,
    });
    await expect(deleteProjectFile('proj_alice', INTRUDER_USER, 'file_1')).rejects.toMatchObject({
      status: 403,
    });
    await expect(listProjectEnvVars('proj_alice', INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('always derives project ownerId from authenticated identity and ignores spoofed fields', async () => {
    const created = await createProjectForUser(OWNER_USER, {
      name: 'Owned Site',
      slug: 'owned-site',
      description: 'Valid site',
      sourceType: 'blank',
      framework: 'static',
      templateId: null,
      aiPrompt: '',
      // @ts-expect-error Intentional spoof test simulating raw client body coercion
      ownerId: INTRUDER_USER.uid,
    });
    expect(created.ownerId).toBe(OWNER_USER.uid);
    expect(state.docs.get(`projects/${created.id}`)?.ownerId).toBe(OWNER_USER.uid);
  });

  it('blocks path traversal, null bytes, secrets, and executable uploads', () => {
    expect(validateProjectFile('../etc/passwd', 128).ok).toBe(false);
    expect(validateProjectFile('subdir/../../secret.html', 128).ok).toBe(false);
    expect(validateProjectFile('C:\\Windows\\win.ini', 128).ok).toBe(false);
    expect(validateProjectFile('bad\0file.html', 128).ok).toBe(false);
    expect(validateProjectFile('.env', 128).ok).toBe(false);
    expect(validateProjectFile('payload.sh', 128).ok).toBe(false);
    expect(validateProjectFile('payload.php', 128).ok).toBe(false);
    expect(validateProjectFile('assets/hero.css', 1024).ok).toBe(true);
  });
});
