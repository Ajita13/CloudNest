import { describe, expect, it } from 'vitest';
import { resolveStorageBackend, type BlobBucket } from '@/lib/firebase/blob-store';
import {
  computeDeploymentManifestDiff,
  selectRetentionDeletionCandidates,
} from '@/lib/deploy/version-diff';
import {
  BuildJobCancelledError,
  claimNextBuildJob,
  enqueueBuildJob,
  reclaimStaleBuildJobs,
  requestCancelBuildJob,
  runIsolatedStaticBuildValidation,
  transitionBuildJobState,
  type BuildQueueDb,
  type BuildQueueDocRef,
  type BuildQueueQuery,
} from '@/lib/jobs/build-queue';
import { S3BlobBucket } from '@/lib/storage/s3-blob-bucket';

function createMemoryQueueDb(): { db: BuildQueueDb; store: Map<string, Record<string, unknown>> } {
  const store = new Map<string, Record<string, unknown>>();

  const makeDocRef = (col: string, id: string): BuildQueueDocRef => ({
    id,
    async get() {
      const data = store.get(`${col}/${id}`);
      return {
        exists: Boolean(data),
        id,
        ref: makeDocRef(col, id),
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    async set(data, options) {
      const prev = store.get(`${col}/${id}`) ?? {};
      store.set(
        `${col}/${id}`,
        options?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data),
      );
    },
  });

  const makeQuery = (
    col: string,
    filters: Array<{ field: string; value: unknown }>,
  ): BuildQueueQuery => ({
    where(field, _op, value) {
      return makeQuery(col, [...filters, { field, value }]);
    },
    async get() {
      const docs = Array.from(store.entries())
        .filter(([key, doc]) => {
          if (!key.startsWith(`${col}/`)) return false;
          return filters.every((f) => doc[f.field] === f.value);
        })
        .map(([key, doc]) => {
          const id = key.slice(col.length + 1);
          return {
            exists: true,
            id,
            ref: makeDocRef(col, id),
            data: () => structuredClone(doc),
          };
        });
      return { empty: docs.length === 0, docs };
    },
  });

  const db: BuildQueueDb = {
    collection: (col) => ({
      ...makeQuery(col, []),
      doc: (id) => makeDocRef(col, id),
    }),
    async runTransaction(fn) {
      const tx = {
        async get(target: BuildQueueDocRef | BuildQueueQuery) {
          return target.get();
        },
        set(
          target: BuildQueueDocRef,
          data: Record<string, unknown>,
          options?: { merge?: boolean },
        ) {
          const collectionPrefix =
            Array.from(store.keys())
              .find((k) => k.endsWith(`/${target.id}`))
              ?.split('/')[0] ?? 'build_jobs';
          const key = target.id.startsWith('dep_')
            ? `deployments/${target.id}`
            : `${collectionPrefix}/${target.id}`;
          const prev = store.get(key) ?? {};
          store.set(
            key,
            options?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data),
          );
        },
      };
      return fn(tx);
    },
  };

  return { db, store };
}

describe('MinIO S3 storage & 8-state async build engine', () => {
  it('signs SigV4 requests for MinIO/S3 PUT, GET, HEAD, COPY, DELETE and resolves s3 backend', async () => {
    const objects = new Map<string, Buffer>();
    const s3Fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? 'GET';
      const headers = new Headers(init?.headers);
      expect(headers.get('Authorization')).toContain('AWS4-HMAC-SHA256');
      expect(headers.get('x-amz-date')).toBeTruthy();

      const prefix = '/cloudnest-s3-unit-bucket';
      if (url.pathname === prefix && method === 'HEAD') {
        return new Response(null, { status: 200 });
      }
      if (
        url.pathname === prefix &&
        method === 'GET' &&
        url.searchParams.get('list-type') === '2'
      ) {
        const keyPrefix = url.searchParams.get('prefix') ?? '';
        const matching = Array.from(objects.keys()).filter((k) => k.startsWith(keyPrefix));
        const xml = `<ListBucketResult><IsTruncated>false</IsTruncated>${matching
          .map((k) => `<Contents><Key>${k}</Key></Contents>`)
          .join('')}</ListBucketResult>`;
        return new Response(xml, { status: 200 });
      }
      const key = url.pathname.replace(/^\/cloudnest-s3-unit-bucket\//, '');
      if (method === 'PUT') {
        const copySource = headers.get('x-amz-copy-source');
        if (copySource) {
          const srcKey = decodeURIComponent(
            copySource.replace(/^\/cloudnest-s3-unit-bucket\//, ''),
          );
          const srcData = objects.get(srcKey);
          if (!srcData) return new Response(null, { status: 404 });
          objects.set(key, Buffer.from(srcData));
          return new Response(null, { status: 200 });
        }
        const buf = Buffer.from((init?.body as Uint8Array) ?? []);
        objects.set(key, buf);
        return new Response(null, { status: 200 });
      }
      if (method === 'GET') {
        const val = objects.get(key);
        return val
          ? new Response(new Uint8Array(val), { status: 200 })
          : new Response(null, { status: 404 });
      }
      if (method === 'HEAD') {
        return objects.has(key)
          ? new Response(null, { status: 200 })
          : new Response(null, { status: 404 });
      }
      if (method === 'DELETE') {
        objects.delete(key);
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 405 });
    }) as typeof fetch;

    const s3 = new S3BlobBucket({
      endpoint: 'http://localhost:9000',
      bucket: 'cloudnest-s3-unit-bucket',
      accessKeyId: 'minioadmin',
      secretAccessKey: 'minioadmin',
      fetchImpl: s3Fetch,
    });

    const resolved = await resolveStorageBackend(null, undefined, s3 as BlobBucket);
    expect(resolved.mode).toBe('s3');

    await s3.file('sites/demo/v1/index.html').save(Buffer.from('<h1>S3 Live</h1>'), {
      contentType: 'text/html',
    });
    expect(await s3.file('sites/demo/v1/index.html').exists()).toEqual([true]);
    const [downloaded] = await s3.file('sites/demo/v1/index.html').download();
    expect(downloaded.toString('utf-8')).toBe('<h1>S3 Live</h1>');

    await s3.file('sites/demo/v1/index.html').copy('sites/demo/v2/index.html');
    expect(await s3.file('sites/demo/v2/index.html').exists()).toEqual([true]);

    const delRes = await s3.deleteFiles({ prefix: 'sites/demo/' });
    expect(delRes.deletedCount).toBe(2);
    expect(objects.size).toBe(0);
  });

  it('prevents duplicate jobs via idempotencyKey and walks through all build states to PUBLISHED', async () => {
    const { db, store } = createMemoryQueueDb();
    store.set('deployments/dep_1', {
      id: 'dep_1',
      projectId: 'proj_1',
      ownerId: 'user_1',
      status: 'queued',
    });

    const first = await enqueueBuildJob(db, {
      projectId: 'proj_1',
      deploymentId: 'dep_1',
      ownerId: 'user_1',
      idempotencyKey: 'deploy-proj1-v1',
    });
    const duplicate = await enqueueBuildJob(db, {
      projectId: 'proj_1',
      deploymentId: 'dep_1',
      ownerId: 'user_1',
      idempotencyKey: 'deploy-proj1-v1',
    });

    expect(first.deduplicated).toBe(false);
    expect(duplicate.deduplicated).toBe(true);
    expect(duplicate.job.id).toBe(first.job.id);

    const claimed = await claimNextBuildJob(db, 'worker_1');
    expect(claimed?.state).toBe('PROCESSING');
    expect(claimed?.attemptCount).toBe(1);

    await transitionBuildJobState(db, {
      jobId: first.job.id,
      workerId: 'worker_1',
      nextState: 'BUILDING',
      message: 'Compiling bundle',
    });
    await transitionBuildJobState(db, {
      jobId: first.job.id,
      workerId: 'worker_1',
      nextState: 'VALIDATING',
      message: 'Validating outputs',
    });
    await transitionBuildJobState(db, {
      jobId: first.job.id,
      workerId: 'worker_1',
      nextState: 'DEPLOYING',
      message: 'Uploading artifact',
    });
    const published = await transitionBuildJobState(db, {
      jobId: first.job.id,
      workerId: 'worker_1',
      nextState: 'PUBLISHED',
      message: 'Live',
    });

    expect(published.state).toBe('PUBLISHED');
    expect(store.get('deployments/dep_1')?.status).toBe('live');
    expect(store.get('deployments/dep_1')?.jobState).toBe('PUBLISHED');
  });

  it('handles user cancellation cleanly and blocks unauthorized cancellation attempts', async () => {
    const { db, store } = createMemoryQueueDb();
    store.set('deployments/dep_cancel', {
      id: 'dep_cancel',
      projectId: 'proj_2',
      ownerId: 'user_owner',
      status: 'queued',
    });

    const { job } = await enqueueBuildJob(db, {
      projectId: 'proj_2',
      deploymentId: 'dep_cancel',
      ownerId: 'user_owner',
      idempotencyKey: 'cancel-test',
    });

    await expect(
      requestCancelBuildJob(db, { jobId: job.id, ownerId: 'user_intruder' }),
    ).rejects.toMatchObject({ status: 403 });

    const claimed = await claimNextBuildJob(db, 'worker_c');
    expect(claimed?.state).toBe('PROCESSING');

    await requestCancelBuildJob(db, { jobId: job.id, ownerId: 'user_owner' });

    await expect(
      transitionBuildJobState(db, {
        jobId: job.id,
        workerId: 'worker_c',
        nextState: 'DEPLOYING',
      }),
    ).rejects.toBeInstanceOf(BuildJobCancelledError);

    expect(store.get(`build_jobs/${job.id}`)?.state).toBe('CANCELLED');
    expect(store.get('deployments/dep_cancel')?.status).toBe('cancelled');
  });

  it('reclaims crashed worker leases, retries automatically, and dead-letters after maxAttempts', async () => {
    const { db, store } = createMemoryQueueDb();
    store.set('deployments/dep_crash', {
      id: 'dep_crash',
      projectId: 'proj_crash',
      ownerId: 'user_1',
      status: 'queued',
    });

    const { job } = await enqueueBuildJob(db, {
      projectId: 'proj_crash',
      deploymentId: 'dep_crash',
      ownerId: 'user_1',
      maxAttempts: 2,
      idempotencyKey: 'crash-recovery',
    });

    // Simulate Attempt 1 claimed with an expired lease (crashed worker)
    await claimNextBuildJob(db, 'dead-worker-1', -5_000);
    const firstReclaim = await reclaimStaleBuildJobs(db, Date.now() + 1_000);
    expect(firstReclaim.reclaimed).toContain(job.id);
    expect(firstReclaim.deadLettered).toEqual([]);
    expect(store.get(`build_jobs/${job.id}`)?.state).toBe('QUEUED');

    // Attempt 2 claimed with expired lease -> exhausts maxAttempts -> FAILED + deadLetter
    await claimNextBuildJob(db, 'dead-worker-2', -5_000);
    const secondReclaim = await reclaimStaleBuildJobs(db, Date.now() + 1_000);
    expect(secondReclaim.deadLettered).toContain(job.id);
    expect(store.get(`build_jobs/${job.id}`)?.state).toBe('FAILED');
    expect(store.get(`build_jobs/${job.id}`)?.deadLetter).toBe(true);
    expect(store.get('deployments/dep_crash')?.status).toBe('failed');
  });

  it('validates static website output in isolated workspace and rejects unsafe paths/scripts', async () => {
    const ok = await runIsolatedStaticBuildValidation([
      { path: 'index.html', buffer: Buffer.from('<!doctype html><html><body>Hi</body></html>') },
      { path: 'styles.css', buffer: Buffer.from('body { margin: 0; }') },
    ]);
    expect(ok.fileCount).toBe(2);

    await expect(
      runIsolatedStaticBuildValidation([
        { path: 'index.html', buffer: Buffer.from('<h1>Hi</h1>') },
        { path: '../../etc/passwd', buffer: Buffer.from('bad') },
      ]),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      runIsolatedStaticBuildValidation([
        { path: 'index.html', buffer: Buffer.from('<h1>Hi</h1>') },
        { path: 'api/shell.php', buffer: Buffer.from('<?php system($_GET["c"]); ?>') },
      ]),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      runIsolatedStaticBuildValidation([{ path: 'styles.css', buffer: Buffer.from('body{}') }]),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('computes file-level deployment diffs and enforces retention without deleting active releases', () => {
    const diff = computeDeploymentManifestDiff(
      [
        { path: 'index.html', sizeBytes: 1200, sha256: 'hash_html_v1' },
        { path: 'styles.css', sizeBytes: 400, sha256: 'hash_css_same' },
        { path: 'legacy.js', sizeBytes: 300, sha256: 'hash_legacy' },
      ],
      [
        { path: 'index.html', sizeBytes: 1450, sha256: 'hash_html_v2' },
        { path: 'styles.css', sizeBytes: 400, sha256: 'hash_css_same' },
        { path: 'about.html', sizeBytes: 800, sha256: 'hash_about' },
      ],
    );

    expect(diff.summary).toEqual({
      added: 1,
      removed: 1,
      modified: 1,
      unchanged: 1,
      totalLeftBytes: 1900,
      totalRightBytes: 2650,
      totalDeltaBytes: 750,
    });

    const candidates = selectRetentionDeletionCandidates(
      [
        { id: 'dep_v1', isActive: true, createdAt: '2026-01-01T00:00:00.000Z', status: 'live' },
        {
          id: 'dep_v2',
          isActive: false,
          createdAt: '2026-01-02T00:00:00.000Z',
          status: 'superseded',
        },
        {
          id: 'dep_v3',
          isActive: false,
          createdAt: '2026-01-03T00:00:00.000Z',
          status: 'superseded',
        },
        {
          id: 'dep_v4',
          isActive: false,
          createdAt: '2026-01-04T00:00:00.000Z',
          status: 'superseded',
        },
        { id: 'dep_v5', isActive: false, createdAt: '2026-01-05T00:00:00.000Z', status: 'failed' },
      ],
      'dep_v1',
      2,
    );

    expect(candidates.map((c) => c.id)).toEqual(['dep_v3', 'dep_v2']);
    expect(candidates.some((c) => c.id === 'dep_v1')).toBe(false);
  });
});
