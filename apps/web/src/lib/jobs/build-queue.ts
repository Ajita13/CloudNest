import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildJobDocSchema,
  type BuildJobDoc,
  type BuildJobState,
  type BuildJobType,
  type DeploymentStatus,
} from '@/lib/schemas/firestore';

export const BUILD_JOB_STATES = [
  'QUEUED',
  'PROCESSING',
  'BUILDING',
  'VALIDATING',
  'DEPLOYING',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
] as const;

export const ACTIVE_BUILD_JOB_STATES: readonly BuildJobState[] = [
  'QUEUED',
  'PROCESSING',
  'BUILDING',
  'VALIDATING',
  'DEPLOYING',
];

export const TERMINAL_BUILD_JOB_STATES: readonly BuildJobState[] = [
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
];

export class BuildJobError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'BuildJobError';
    this.status = status;
  }
}

export class BuildJobCancelledError extends BuildJobError {
  constructor(message = 'Deployment job cancelled by user.') {
    super(message, 409);
    this.name = 'BuildJobCancelledError';
  }
}

export interface BuildQueueDocSnapshot {
  exists: boolean;
  id: string;
  ref: BuildQueueDocRef;
  data(): Record<string, unknown> | undefined;
}

export interface BuildQueueQuerySnapshot {
  empty: boolean;
  docs: BuildQueueDocSnapshot[];
}

export interface BuildQueueDocRef {
  id: string;
  get(): Promise<BuildQueueDocSnapshot>;
  set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<unknown>;
  delete?(): Promise<unknown>;
}

export interface BuildQueueQuery {
  where(field: string, op: string, value: unknown): BuildQueueQuery;
  limit?(count: number): BuildQueueQuery;
  get(): Promise<BuildQueueQuerySnapshot>;
}

export interface BuildQueueCollection extends BuildQueueQuery {
  doc(id: string): BuildQueueDocRef;
}

export interface BuildQueueTransaction {
  get(
    target: BuildQueueDocRef | BuildQueueQuery,
  ): Promise<BuildQueueDocSnapshot | BuildQueueQuerySnapshot>;
  set(target: BuildQueueDocRef, data: Record<string, unknown>, options?: { merge?: boolean }): void;
}

export interface BuildQueueDb {
  collection(name: string): BuildQueueCollection;
  runTransaction<T>(fn: (tx: BuildQueueTransaction) => Promise<T>): Promise<T>;
}

export function mapJobStateToDeploymentStatus(state: BuildJobState): DeploymentStatus {
  switch (state) {
    case 'QUEUED':
      return 'queued';
    case 'PROCESSING':
    case 'BUILDING':
    case 'VALIDATING':
      return 'building';
    case 'DEPLOYING':
      return 'uploading';
    case 'PUBLISHED':
      return 'live';
    case 'FAILED':
      return 'failed';
    case 'CANCELLED':
      return 'cancelled';
  }
}

function logLine(level: 'info' | 'warn' | 'error', message: string) {
  return {
    ts: new Date().toISOString(),
    level,
    message,
  };
}

export async function enqueueBuildJob(
  db: BuildQueueDb,
  input: {
    type?: BuildJobType;
    projectId: string;
    deploymentId?: string | null;
    ownerId: string;
    idempotencyKey?: string;
    maxAttempts?: number;
    payload?: Record<string, unknown>;
  },
): Promise<{ job: BuildJobDoc; deduplicated: boolean }> {
  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    `${input.type ?? 'deploy'}:${input.projectId}:${input.deploymentId ?? 'auto'}`;

  const existingSnap = await db
    .collection('build_jobs')
    .where('projectId', '==', input.projectId)
    .get();

  for (const docSnap of existingSnap.docs) {
    const raw = docSnap.data();
    const parsed = buildJobDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const candidate = parsed.data;
    if (
      candidate.idempotencyKey === idempotencyKey &&
      ACTIVE_BUILD_JOB_STATES.includes(candidate.state)
    ) {
      return { job: candidate, deduplicated: true };
    }
  }

  const now = new Date().toISOString();
  const id = `job_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const job = buildJobDocSchema.parse({
    id,
    type: input.type ?? 'deploy',
    projectId: input.projectId,
    deploymentId: input.deploymentId ?? null,
    ownerId: input.ownerId,
    state: 'QUEUED',
    attemptCount: 0,
    maxAttempts: input.maxAttempts ?? 3,
    idempotencyKey,
    cancelRequested: false,
    workerId: null,
    leaseExpiresAt: null,
    errorMessage: null,
    deadLetter: false,
    deadLetterReason: null,
    logs: [logLine('info', `Queued ${input.type ?? 'deploy'} job ${id}.`)],
    payload: input.payload ?? {},
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    finishedAt: null,
  });

  await db.collection('build_jobs').doc(id).set(job);
  return { job, deduplicated: false };
}

export async function claimNextBuildJob(
  db: BuildQueueDb,
  workerId: string,
  leaseDurationMs = 45_000,
): Promise<BuildJobDoc | null> {
  const queuedSnap = await db.collection('build_jobs').where('state', '==', 'QUEUED').get();

  if (queuedSnap.empty) {
    return null;
  }

  const candidates = queuedSnap.docs
    .map((d) => buildJobDocSchema.safeParse(d.data()))
    .filter((r): r is { success: true; data: BuildJobDoc } => r.success)
    .map((r) => r.data)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const candidate of candidates) {
    const jobRef = db.collection('build_jobs').doc(candidate.id);
    const claimed = await db.runTransaction(async (tx) => {
      const latestSnap = (await tx.get(jobRef)) as BuildQueueDocSnapshot;
      if (!latestSnap.exists) return null;
      const latestParsed = buildJobDocSchema.safeParse(latestSnap.data());
      if (!latestParsed.success) return null;
      const latest = latestParsed.data;
      if (latest.state !== 'QUEUED') {
        return null;
      }

      const now = new Date().toISOString();
      if (latest.cancelRequested) {
        const cancelled = buildJobDocSchema.parse({
          ...latest,
          state: 'CANCELLED',
          workerId,
          leaseExpiresAt: null,
          finishedAt: now,
          updatedAt: now,
          logs: [...latest.logs, logLine('warn', 'Cancelled before worker execution started.')],
        });
        tx.set(jobRef, cancelled);
        if (latest.deploymentId) {
          tx.set(
            db.collection('deployments').doc(latest.deploymentId),
            {
              status: 'cancelled',
              jobState: 'CANCELLED',
              finishedAt: now,
              isActive: false,
            },
            { merge: true },
          );
        }
        return null;
      }

      const nextAttempt = latest.attemptCount + 1;
      const leaseExpiresAt = new Date(Date.now() + leaseDurationMs).toISOString();
      const updated = buildJobDocSchema.parse({
        ...latest,
        state: 'PROCESSING',
        attemptCount: nextAttempt,
        workerId,
        leaseExpiresAt,
        startedAt: latest.startedAt ?? now,
        updatedAt: now,
        logs: [
          ...latest.logs,
          logLine(
            'info',
            `Worker ${workerId} claimed job (attempt ${nextAttempt}/${latest.maxAttempts}).`,
          ),
        ],
      });
      tx.set(jobRef, updated);
      if (latest.deploymentId) {
        tx.set(
          db.collection('deployments').doc(latest.deploymentId),
          {
            status: mapJobStateToDeploymentStatus('PROCESSING'),
            jobState: 'PROCESSING',
          },
          { merge: true },
        );
      }
      return updated;
    });

    if (claimed) {
      return claimed;
    }
  }

  return null;
}

export async function transitionBuildJobState(
  db: BuildQueueDb,
  params: {
    jobId: string;
    workerId: string;
    nextState: BuildJobState;
    message?: string;
    leaseDurationMs?: number;
    extraDeploymentPatch?: Record<string, unknown>;
  },
): Promise<BuildJobDoc> {
  const jobRef = db.collection('build_jobs').doc(params.jobId);

  const result = await db.runTransaction(async (tx) => {
    const snap = (await tx.get(jobRef)) as BuildQueueDocSnapshot;
    if (!snap.exists) {
      throw new BuildJobError('Build job not found.', 404);
    }
    const job = buildJobDocSchema.parse(snap.data());
    if (job.workerId && job.workerId !== params.workerId && job.state !== 'QUEUED') {
      throw new BuildJobError(`Build job ${job.id} lease owned by another worker.`, 409);
    }

    const now = new Date().toISOString();
    if (job.cancelRequested && params.nextState !== 'CANCELLED') {
      const cancelled = buildJobDocSchema.parse({
        ...job,
        state: 'CANCELLED',
        leaseExpiresAt: null,
        finishedAt: now,
        updatedAt: now,
        logs: [...job.logs, logLine('warn', `Job cancelled during ${job.state} phase.`)],
      });
      tx.set(jobRef, cancelled);
      if (job.deploymentId) {
        tx.set(
          db.collection('deployments').doc(job.deploymentId),
          {
            status: 'cancelled',
            jobState: 'CANCELLED',
            finishedAt: now,
            isActive: false,
          },
          { merge: true },
        );
      }
      return { kind: 'cancelled' as const, job: cancelled };
    }

    const isTerminal = TERMINAL_BUILD_JOB_STATES.includes(params.nextState);
    const updated = buildJobDocSchema.parse({
      ...job,
      state: params.nextState,
      leaseExpiresAt: isTerminal
        ? null
        : new Date(Date.now() + (params.leaseDurationMs ?? 45_000)).toISOString(),
      updatedAt: now,
      finishedAt: isTerminal ? now : job.finishedAt,
      logs: params.message
        ? [...job.logs, logLine(params.nextState === 'FAILED' ? 'error' : 'info', params.message)]
        : job.logs,
    });
    tx.set(jobRef, updated);

    if (job.deploymentId) {
      tx.set(
        db.collection('deployments').doc(job.deploymentId),
        {
          status: mapJobStateToDeploymentStatus(params.nextState),
          jobState: params.nextState,
          ...(isTerminal ? { finishedAt: now } : {}),
          ...(params.extraDeploymentPatch ?? {}),
        },
        { merge: true },
      );
    }

    return { kind: 'updated' as const, job: updated };
  });

  if (result.kind === 'cancelled') {
    throw new BuildJobCancelledError();
  }
  return result.job;
}

export async function failOrRetryBuildJob(
  db: BuildQueueDb,
  params: {
    jobId: string;
    workerId: string;
    errorMessage: string;
    retryable?: boolean;
  },
): Promise<{ job: BuildJobDoc; requeued: boolean; deadLettered: boolean }> {
  const jobRef = db.collection('build_jobs').doc(params.jobId);

  return db.runTransaction(async (tx) => {
    const snap = (await tx.get(jobRef)) as BuildQueueDocSnapshot;
    if (!snap.exists) {
      throw new BuildJobError('Build job not found.', 404);
    }
    const job = buildJobDocSchema.parse(snap.data());
    const now = new Date().toISOString();

    if (job.cancelRequested) {
      const cancelled = buildJobDocSchema.parse({
        ...job,
        state: 'CANCELLED',
        leaseExpiresAt: null,
        finishedAt: now,
        updatedAt: now,
        logs: [...job.logs, logLine('warn', 'Cancelled while handling build failure.')],
      });
      tx.set(jobRef, cancelled);
      if (job.deploymentId) {
        tx.set(
          db.collection('deployments').doc(job.deploymentId),
          { status: 'cancelled', jobState: 'CANCELLED', finishedAt: now, isActive: false },
          { merge: true },
        );
      }
      return { job: cancelled, requeued: false, deadLettered: false };
    }

    const canRetry = Boolean(params.retryable ?? true) && job.attemptCount < job.maxAttempts;
    if (canRetry) {
      const requeued = buildJobDocSchema.parse({
        ...job,
        state: 'QUEUED',
        workerId: null,
        leaseExpiresAt: null,
        errorMessage: params.errorMessage,
        updatedAt: now,
        logs: [
          ...job.logs,
          logLine(
            'warn',
            `Attempt ${job.attemptCount}/${job.maxAttempts} failed (${params.errorMessage}); re-queued for automatic retry.`,
          ),
        ],
      });
      tx.set(jobRef, requeued);
      if (job.deploymentId) {
        tx.set(
          db.collection('deployments').doc(job.deploymentId),
          {
            status: 'queued',
            jobState: 'QUEUED',
            errorMessage: params.errorMessage,
          },
          { merge: true },
        );
      }
      return { job: requeued, requeued: true, deadLettered: false };
    }

    const reason =
      job.attemptCount >= job.maxAttempts
        ? `Exhausted ${job.maxAttempts} build attempt(s): ${params.errorMessage}`
        : `Non-retryable build error: ${params.errorMessage}`;

    const failed = buildJobDocSchema.parse({
      ...job,
      state: 'FAILED',
      workerId: null,
      leaseExpiresAt: null,
      errorMessage: params.errorMessage,
      deadLetter: true,
      deadLetterReason: reason,
      finishedAt: now,
      updatedAt: now,
      logs: [...job.logs, logLine('error', `Dead-lettered: ${reason}`)],
    });
    tx.set(jobRef, failed);
    if (job.deploymentId) {
      tx.set(
        db.collection('deployments').doc(job.deploymentId),
        {
          status: 'failed',
          jobState: 'FAILED',
          errorMessage: params.errorMessage,
          isActive: false,
          finishedAt: now,
        },
        { merge: true },
      );
    }
    return { job: failed, requeued: false, deadLettered: true };
  });
}

export async function requestCancelBuildJob(
  db: BuildQueueDb,
  params: { jobId?: string; deploymentId?: string; ownerId: string },
): Promise<BuildJobDoc> {
  let targetJobId = params.jobId;
  if (!targetJobId && params.deploymentId) {
    const depJobs = await db
      .collection('build_jobs')
      .where('deploymentId', '==', params.deploymentId)
      .get();
    targetJobId = depJobs.docs[0]?.id;
  }
  if (!targetJobId) {
    throw new BuildJobError('Build job not found for deployment.', 404);
  }

  const jobRef = db.collection('build_jobs').doc(targetJobId);
  return db.runTransaction(async (tx) => {
    const snap = (await tx.get(jobRef)) as BuildQueueDocSnapshot;
    if (!snap.exists) {
      throw new BuildJobError('Build job not found.', 404);
    }
    const job = buildJobDocSchema.parse(snap.data());
    if (job.ownerId !== params.ownerId) {
      throw new BuildJobError('Forbidden.', 403);
    }
    if (TERMINAL_BUILD_JOB_STATES.includes(job.state)) {
      return job;
    }

    const now = new Date().toISOString();
    const cancelImmediately = job.state === 'QUEUED';
    const next = buildJobDocSchema.parse({
      ...job,
      cancelRequested: true,
      state: cancelImmediately ? 'CANCELLED' : job.state,
      leaseExpiresAt: cancelImmediately ? null : job.leaseExpiresAt,
      finishedAt: cancelImmediately ? now : job.finishedAt,
      updatedAt: now,
      logs: [
        ...job.logs,
        logLine(
          'warn',
          cancelImmediately
            ? 'Deployment cancelled cleanly before execution.'
            : 'Cancellation requested; halting active build safely.',
        ),
      ],
    });
    tx.set(jobRef, next);
    if (cancelImmediately && job.deploymentId) {
      tx.set(
        db.collection('deployments').doc(job.deploymentId),
        {
          status: 'cancelled',
          jobState: 'CANCELLED',
          isActive: false,
          finishedAt: now,
        },
        { merge: true },
      );
    }
    return next;
  });
}

/**
 * Reclaims jobs abandoned by crashed workers whose lease has expired.
 * Re-queues up to maxAttempts, or moves to FAILED + deadLetter.
 */
export async function reclaimStaleBuildJobs(
  db: BuildQueueDb,
  nowMs = Date.now(),
): Promise<{ reclaimed: string[]; deadLettered: string[] }> {
  const activeStates: BuildJobState[] = ['PROCESSING', 'BUILDING', 'VALIDATING', 'DEPLOYING'];
  const reclaimed: string[] = [];
  const deadLettered: string[] = [];

  for (const state of activeStates) {
    const snap = await db.collection('build_jobs').where('state', '==', state).get();
    for (const docSnap of snap.docs) {
      const parsed = buildJobDocSchema.safeParse(docSnap.data());
      if (!parsed.success) continue;
      const job = parsed.data;
      if (!job.leaseExpiresAt) continue;
      const expMs = Date.parse(job.leaseExpiresAt);
      if (!Number.isFinite(expMs) || expMs > nowMs) continue;

      const res = await failOrRetryBuildJob(db, {
        jobId: job.id,
        workerId: job.workerId ?? 'watchdog',
        errorMessage: `Worker lease expired during ${job.state} stage (recovered after worker crash/timeout).`,
        retryable: true,
      });

      if (res.requeued) {
        reclaimed.push(job.id);
      } else if (res.deadLettered) {
        deadLettered.push(job.id);
      }
    }
  }

  return { reclaimed, deadLettered };
}

/**
 * Materializes and validates untrusted static website files inside an isolated temporary workspace.
 * Enforces path containment, bans server-side code execution payloads, verifies index.html,
 * and unconditionally cleans up the temporary workspace afterwards.
 */
export async function runIsolatedStaticBuildValidation(
  files: Array<{ path: string; buffer: Buffer }>,
): Promise<{ fileCount: number; totalBytes: number }> {
  const sandboxRoot = path.join(
    os.tmpdir(),
    `cloudnest-build-${randomUUID().replace(/-/g, '').slice(0, 12)}`,
  );
  await mkdir(sandboxRoot, { recursive: true });

  try {
    let totalBytes = 0;
    let hasIndexHtml = false;

    for (const item of files) {
      const normalized = item.path.replace(/\\/g, '/').replace(/^\/+/, '');
      if (
        !normalized ||
        normalized.split('/').some((part) => part === '..' || part === '') ||
        /\.(php|py|rb|sh|exe|bat|cmd|ps1|dll|so|jsp|asp)$/i.test(normalized)
      ) {
        throw new BuildJobError(`Blocked unsafe build artifact path "${item.path}".`, 400);
      }

      const resolved = path.resolve(sandboxRoot, normalized);
      if (!resolved.startsWith(`${path.resolve(sandboxRoot)}${path.sep}`)) {
        throw new BuildJobError(`Path traversal blocked during build for "${item.path}".`, 400);
      }

      if (normalized.toLowerCase() === 'index.html') {
        hasIndexHtml = true;
      }

      await mkdir(path.dirname(resolved), { recursive: true });
      await writeFile(resolved, item.buffer);
      totalBytes += item.buffer.byteLength;
    }

    if (!hasIndexHtml) {
      throw new BuildJobError('Build output is missing required root index.html entry.', 400);
    }

    return { fileCount: files.length, totalBytes };
  } finally {
    await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}
