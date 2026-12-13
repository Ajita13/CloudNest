import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { pruneDeploymentRetention, runClaimedBuildJobInWorker } from '@/lib/firebase/deployments';
import {
  claimNextBuildJob,
  failOrRetryBuildJob,
  reclaimStaleBuildJobs,
  transitionBuildJobState,
  type BuildQueueDb,
} from '@/lib/jobs/build-queue';

export const dynamic = 'force-dynamic';

function tokensMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf-8');
  const b = Buffer.from(provided, 'utf-8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Worker control-plane tick endpoint called by @cloudnest/worker.
 * Reclaims crashed leases and executes the next queued job end-to-end.
 */
export async function POST(request: Request) {
  const env = getServerEnv();
  const expectedToken = env.BUILD_WORKER_TOKEN;
  const providedToken = request.headers.get('x-worker-token') ?? '';

  if (!expectedToken || !providedToken || !tokensMatch(expectedToken, providedToken)) {
    return NextResponse.json({ error: 'Unauthorized worker credentials.' }, { status: 401 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Firestore Admin unavailable.' }, { status: 503 });
  }

  const queueDb = db as unknown as BuildQueueDb;
  let body: { workerId?: string } = {};
  try {
    body = (await request.json()) as { workerId?: string };
  } catch {
    // Optional body
  }

  const workerId = body.workerId?.trim() || 'cloudnest-worker';
  const reclaimed = await reclaimStaleBuildJobs(queueDb);
  const job = await claimNextBuildJob(queueDb, workerId);

  if (!job) {
    return NextResponse.json({
      idle: true,
      reclaimed: reclaimed.reclaimed,
      deadLettered: reclaimed.deadLettered,
    });
  }

  try {
    if (job.type === 'deploy' && job.deploymentId) {
      const deployment = await runClaimedBuildJobInWorker(job, workerId);
      return NextResponse.json({
        idle: false,
        processedJobId: job.id,
        deploymentId: deployment?.id ?? job.deploymentId,
        deploymentStatus: deployment?.status ?? null,
        reclaimed: reclaimed.reclaimed,
        deadLettered: reclaimed.deadLettered,
      });
    }

    if (job.type === 'cleanup') {
      await pruneDeploymentRetention(job.projectId, job.ownerId);
    }

    await transitionBuildJobState(queueDb, {
      jobId: job.id,
      workerId,
      nextState: 'VALIDATING',
      message: `Worker ${workerId} validated ${job.type} job.`,
    });
    await transitionBuildJobState(queueDb, {
      jobId: job.id,
      workerId,
      nextState: 'PUBLISHED',
      message: `Worker ${workerId} completed ${job.type} job.`,
    });

    return NextResponse.json({
      idle: false,
      processedJobId: job.id,
      reclaimed: reclaimed.reclaimed,
      deadLettered: reclaimed.deadLettered,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Worker job tick error.';
    await failOrRetryBuildJob(queueDb, {
      jobId: job.id,
      workerId,
      errorMessage: message,
      retryable: true,
    });
    return NextResponse.json({ error: message, processedJobId: job.id }, { status: 500 });
  }
}
