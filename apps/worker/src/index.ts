import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseServerEnv, type ServerEnv } from '@cloudnest/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export function createWorkerConfig(raw: Record<string, string | undefined>): ServerEnv {
  return parseServerEnv(raw);
}

export interface WorkerTickOptions {
  workerId: string;
  internalApiUrl?: string;
  workerToken?: string;
  fetchImpl?: typeof fetch;
}

export interface WorkerTickResult {
  status: 'idle' | 'processed' | 'skipped' | 'error';
  processedJobId?: string;
  reclaimedCount: number;
  deadLetteredCount: number;
  error?: string;
}

export function logWorkerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  details: Record<string, unknown> = {},
): void {
  const payload = {
    ts: new Date().toISOString(),
    service: 'cloudnest-worker',
    level,
    event,
    ...details,
  };
  const line = `${JSON.stringify(payload)}\n`;
  if (level === 'error') {
    process.stderr.write(line);
  } else {
    process.stdout.write(line);
  }
}

export async function runWorkerTick(options: WorkerTickOptions): Promise<WorkerTickResult> {
  if (!options.internalApiUrl || !options.workerToken) {
    return {
      status: 'skipped',
      reclaimedCount: 0,
      deadLetteredCount: 0,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = `${options.internalApiUrl.replace(/\/+$/, '')}/api/internal/worker/tick`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-worker-token': options.workerToken,
        },
        body: JSON.stringify({ workerId: options.workerId }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      return {
        status: 'error',
        reclaimedCount: 0,
        deadLetteredCount: 0,
        error: `Worker tick HTTP ${response.status}`,
      };
    }

    const body = (await response.json()) as {
      idle?: boolean;
      processedJobId?: string;
      reclaimed?: string[];
      deadLettered?: string[];
    };

    const reclaimedCount = body.reclaimed?.length ?? 0;
    const deadLetteredCount = body.deadLettered?.length ?? 0;

    if (body.processedJobId || reclaimedCount > 0 || deadLetteredCount > 0) {
      logWorkerEvent('info', 'tick.completed', {
        workerId: options.workerId,
        processedJobId: body.processedJobId ?? null,
        reclaimedCount,
        deadLetteredCount,
      });
    }

    return {
      status: body.idle ? 'idle' : 'processed',
      processedJobId: body.processedJobId,
      reclaimedCount,
      deadLetteredCount,
    };
  } catch (err: unknown) {
    return {
      status: 'error',
      reclaimedCount: 0,
      deadLetteredCount: 0,
      error: err instanceof Error ? err.message : 'Unknown worker tick error',
    };
  }
}

export function startWorker() {
  const env = createWorkerConfig(process.env);
  const workerId = `worker-${randomUUID().slice(0, 8)}`;
  const internalApiUrl =
    process.env.CLOUDNEST_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://127.0.0.1:3000';
  const workerToken = process.env.BUILD_WORKER_TOKEN;

  logWorkerEvent('info', 'worker.started', {
    workerId,
    concurrency: env.BUILD_CONCURRENCY,
    timeoutMs: env.BUILD_TIMEOUT_MS,
    sandboxImage: env.BUILD_SANDBOX_IMAGE,
    controlPlaneConnected: Boolean(workerToken),
  });

  let shuttingDown = false;
  let inFlightTicks = 0;

  const tick = async () => {
    if (shuttingDown || inFlightTicks >= env.BUILD_CONCURRENCY) {
      return;
    }
    inFlightTicks += 1;
    try {
      const result = await runWorkerTick({
        workerId,
        internalApiUrl,
        workerToken,
      });
      if (result.status === 'error') {
        logWorkerEvent('warn', 'worker.tick_failed', { workerId, error: result.error });
      }
    } finally {
      inFlightTicks -= 1;
    }
  };

  const pollIntervalMs = Number(process.env.WORKER_POLL_INTERVAL_MS || 4_000);
  const timer = setInterval(() => {
    void tick();
  }, pollIntervalMs);

  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(timer);
    logWorkerEvent('info', 'worker.shutting_down', { signal, inFlightTicks });

    const waitLoop = setInterval(() => {
      if (inFlightTicks === 0) {
        clearInterval(waitLoop);
        logWorkerEvent('info', 'worker.stopped', { workerId });
        process.exit(0);
      }
    }, 100);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

const isEntrypoint =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isEntrypoint) {
  startWorker();
}
