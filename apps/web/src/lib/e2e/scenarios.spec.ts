import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserDoc } from '@/lib/schemas/firestore';

type StoreMap = Map<string, Record<string, unknown>>;

const e2eState = vi.hoisted(() => ({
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

class MemQuery {
  constructor(
    private readonly store: StoreMap,
    private readonly prefix: string,
    private readonly filters: Array<{ field: string; value: unknown }> = [],
    private readonly maxCount?: number,
  ) {}

  where(field: string, _op: string, value: unknown) {
    return new MemQuery(
      this.store,
      this.prefix,
      [...this.filters, { field, value }],
      this.maxCount,
    );
  }

  limit(n: number) {
    return new MemQuery(this.store, this.prefix, this.filters, n);
  }

  async get() {
    let docs = Array.from(this.store.entries())
      .filter(
        ([k, v]) =>
          k.startsWith(`${this.prefix}/`) &&
          !k.slice(this.prefix.length + 1).includes('/') &&
          this.filters.every((f) => v[f.field] === f.value),
      )
      .map(([path, v]) => ({
        id: path.split('/').pop() ?? path,
        exists: true,
        ref: new MemDocRef(this.store, path),
        data: () => structuredClone(v),
      }));

    if (typeof this.maxCount === 'number') {
      docs = docs.slice(0, this.maxCount);
    }

    return { docs, empty: docs.length === 0, size: docs.length };
  }
}

class MemColRef extends MemQuery {
  constructor(
    store: StoreMap,
    readonly colPath: string,
  ) {
    super(store, colPath);
    this.colStore = store;
  }

  private readonly colStore: StoreMap;

  doc(id?: string) {
    return new MemDocRef(this.colStore, `${this.colPath}/${id ?? 'auto'}`);
  }
}

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: (name: string) => new MemColRef(e2eState.docs, name),
    batch() {
      const ops: Array<() => Promise<unknown>> = [];
      return {
        set: (ref: MemDocRef, data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          ops.push(() => ref.set(data, opts));
        },
        delete: (ref: MemDocRef) => {
          ops.push(() => ref.delete());
        },
        commit: async () => {
          await Promise.all(ops.map((fn) => fn()));
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (r: MemDocRef | MemQuery) => Promise<unknown>;
        set: (r: MemDocRef, d: Record<string, unknown>, o?: { merge?: boolean }) => Promise<void>;
        delete: (r: MemDocRef) => Promise<void>;
      }) => Promise<T>,
    ): Promise<T> {
      const tx = {
        get: (r: MemDocRef | MemQuery) => r.get(),
        set: (r: MemDocRef, d: Record<string, unknown>, o?: { merge?: boolean }) => r.set(d, o),
        delete: (r: MemDocRef) => r.delete(),
      };
      return fn(tx);
    },
  }),
  getAdminStorage: () => null,
}));
vi.mock('@/lib/firebase/activity', () => ({
  recordActivity: vi.fn(async () => undefined),
  recordNotification: vi.fn(async () => undefined),
}));

import {
  generateWebsiteBuilderWithAi,
  regenerateBuilderSectionWithAi,
} from '@/lib/ai/site-generator';
import { compileBuilderPreviewHtml, compileBuilderToFiles } from '@/lib/builder/compiler';
import {
  compareDeployments,
  deployProject,
  pruneDeploymentRetention,
  rollbackToDeployment,
  runClaimedBuildJobInWorker,
  serveLiveSiteAsset,
} from '@/lib/firebase/deployments';
import { deleteProjectFile, fileIdFromPath, uploadProjectFiles } from '@/lib/firebase/files';
import { createProjectForUser, getProjectWorkspace } from '@/lib/firebase/projects';
import { claimNextBuildJob, type BuildQueueDb } from '@/lib/jobs/build-queue';
import { getAdminDb } from '@/lib/firebase/admin';

const OWNER_USER: UserDoc = {
  uid: 'user_ajita',
  email: 'ajita@cloudnest.test',
  name: 'Ajita',
  photoURL: null,
  plan: 'free',
  storageUsed: 0,
  limits: { maxProjects: 5, maxStorageBytes: 500 * 1024 * 1024, maxCustomDomains: 1 },
  onboardingCompleted: true,
  defaultTheme: 'dark',
  accentColor: 'rose',
  notifications: {
    deploySuccess: true,
    deployFailed: true,
    domainVerified: true,
    weeklyDigest: false,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  lastLoginAt: '2026-01-01T00:00:00.000Z',
};

const INTRUDER_USER: UserDoc = {
  ...OWNER_USER,
  uid: 'user_intruder',
  email: 'intruder@cloudnest.test',
  name: 'Intruder',
};

describe('CloudNest E2E Scenarios 1-4 (AI Generator -> Worker Build -> Versioning/Rollback -> Failure Preservation -> Cross-User Isolation)', () => {
  beforeEach(() => {
    e2eState.docs.clear();
    e2eState.docs.set('users/user_ajita', OWNER_USER as unknown as Record<string, unknown>);
    e2eState.docs.set('users/user_intruder', INTRUDER_USER as unknown as Record<string, unknown>);
    delete process.env.CLOUDNEST_EXTERNAL_WORKER_ONLY;
  });

  it('completes Scenarios 1-4 end to end safely', async () => {
    // SCENARIO 1: Create project -> AI Generate multi-page ecommerce site -> Full Preview -> External Worker Async Build -> Serve Public URL
    const generated = await generateWebsiteBuilderWithAi({
      projectName: 'Lumiere Carry',
      prompt: 'Minimal everyday carry bags and accessories storefront',
      options: {
        category: 'ecommerce',
        preferredPrimaryColor: '#E5142B',
        preferredMode: 'dark',
        requiredPages: ['About', 'Contact'],
        requiredFunctionality: [],
        designPreference: '',
        additionalInstructions: '',
      },
    });
    expect(generated.blueprint.category).toBe('ecommerce');
    expect(generated.builderDocument.pages.length).toBeGreaterThanOrEqual(3);

    const previewHtml = compileBuilderPreviewHtml(generated.builderDocument);
    expect(previewHtml).toContain('<style>');
    expect(previewHtml).toContain('Demo Shopping Bag');

    const project = await createProjectForUser(OWNER_USER, {
      name: 'Lumiere Carry',
      slug: 'lumiere-carry',
      description: 'Minimal everyday carry bags and accessories storefront',
      sourceType: 'ai',
      framework: 'static',
      templateId: null,
      aiPrompt: 'Minimal everyday carry bags and accessories storefront',
      aiOptions: {
        category: 'ecommerce',
        preferredPrimaryColor: '#E5142B',
        preferredMode: 'dark',
        requiredPages: ['About', 'Contact'],
        requiredFunctionality: [],
        designPreference: '',
        additionalInstructions: '',
      },
    });
    expect(project.ownerId).toBe(OWNER_USER.uid);
    await getAdminDb()!.collection('projects').doc(project.id).set(
      {
        builderState: generated.builderDocument,
        websiteBlueprint: generated.blueprint,
      },
      { merge: true },
    );

    // Enqueue deployment with CLOUDNEST_EXTERNAL_WORKER_ONLY=true so @cloudnest/worker runs the pipeline
    process.env.CLOUDNEST_EXTERNAL_WORKER_ONLY = 'true';
    const queuedV1 = await deployProject(OWNER_USER, {
      projectId: project.id,
      commitMessage: 'Initial ecommerce v1 launch',
      async: true,
      idempotencyKey: 'e2e-v1',
    });
    expect(queuedV1.status).toBe('queued');
    expect(queuedV1.jobState).toBe('QUEUED');

    const db = getAdminDb() as unknown as BuildQueueDb;
    const claimedV1 = await claimNextBuildJob(db, 'worker-e2e-1');
    expect(claimedV1).not.toBeNull();

    const liveV1 = await runClaimedBuildJobInWorker(claimedV1!, 'worker-e2e-1');
    expect(liveV1?.status).toBe('live');
    expect(liveV1?.jobState).toBe('PUBLISHED');
    expect(liveV1?.isActive).toBe(true);

    const servedHtmlV1 = await serveLiveSiteAsset('lumiere-carry', []);
    expect(servedHtmlV1?.contentType).toContain('text/html');
    expect(servedHtmlV1?.buffer.toString('utf-8')).toContain('Lumiere Carry');

    const servedCssV1 = await serveLiveSiteAsset('lumiere-carry', ['styles.css']);
    expect(servedCssV1?.contentType).toContain('text/css');

    // SCENARIO 2: Edit website section -> Compile -> Deploy v2 -> Compare v1 vs v2 -> Rollback v1
    process.env.CLOUDNEST_EXTERNAL_WORKER_ONLY = 'false';
    const heroBlock = generated.builderDocument.pages[0]!.blocks.find((b) => b.type === 'hero')!;
    const rewrittenHero = await regenerateBuilderSectionWithAi({
      projectName: 'Lumiere Carry',
      sectionId: heroBlock.id,
      instructions: 'Emphasize Titanium Edition Collection v2 release',
      currentDocument: generated.builderDocument,
    });
    const updatedDoc = {
      ...generated.builderDocument,
      pages: generated.builderDocument.pages.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              blocks: p.blocks.map((b) =>
                b.id === heroBlock.id ? { ...rewrittenHero.block, id: b.id } : b,
              ),
            }
          : p,
      ),
    };

    const compiledV2 = compileBuilderToFiles(updatedDoc);
    await uploadProjectFiles(
      project.id,
      OWNER_USER,
      compiledV2.map((f) => ({
        relativePath: f.relativePath,
        buffer: Buffer.from(
          f.content.replace('Lumiere Carry', 'Lumiere Carry v2 Edition'),
          'utf-8',
        ),
      })),
    );

    const liveV2 = await deployProject(OWNER_USER, {
      projectId: project.id,
      commitMessage: 'Updated hero v2 release',
    });
    expect(liveV2.version).toBe(2);
    expect(liveV2.isActive).toBe(true);

    const diff = await compareDeployments(OWNER_USER.uid, liveV1!.id, liveV2.id);
    expect(diff.diff.summary.modified).toBeGreaterThanOrEqual(1);

    const rolledBack = await rollbackToDeployment(liveV1!.id, OWNER_USER.uid);
    expect(rolledBack.version).toBe(1);
    expect(rolledBack.isActive).toBe(true);

    const servedAfterRollback = await serveLiveSiteAsset('lumiere-carry', []);
    expect(servedAfterRollback?.version).toBe(1);

    // SCENARIO 3: Simulate broken build (missing index.html) -> Fails safely & preserves live v1
    await deleteProjectFile(project.id, OWNER_USER, fileIdFromPath('index.html'));
    const failedV3 = await deployProject(OWNER_USER, {
      projectId: project.id,
      commitMessage: 'Broken release missing index.html',
    });
    expect(failedV3.status).toBe('failed');
    expect(failedV3.jobState).toBe('FAILED');

    const workspaceAfterFailure = await getProjectWorkspace(project.id, OWNER_USER.uid);
    expect(workspaceAfterFailure.project.status).toBe('live');
    expect(workspaceAfterFailure.project.activeDeploymentId).toBe(liveV1!.id);

    const servedWhileV3Failed = await serveLiveSiteAsset('lumiere-carry', []);
    expect(servedWhileV3Failed?.version).toBe(1);

    // Ensure retention cleanup never deletes the active live deployment
    const retention = await pruneDeploymentRetention(project.id, OWNER_USER.uid, 2);
    expect(retention.deletedIds).not.toContain(liveV1!.id);

    // SCENARIO 4: Cross-user access denied (403 Forbidden) across workspace, compare, cancel, rollback, retention
    await expect(getProjectWorkspace(project.id, INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      compareDeployments(INTRUDER_USER.uid, liveV1!.id, liveV2.id),
    ).rejects.toMatchObject({ status: 403 });
    await expect(rollbackToDeployment(liveV2.id, INTRUDER_USER.uid)).rejects.toMatchObject({
      status: 403,
    });
    await expect(pruneDeploymentRetention(project.id, INTRUDER_USER.uid, 2)).rejects.toMatchObject({
      status: 403,
    });
  });
});
