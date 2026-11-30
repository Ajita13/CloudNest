import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { parseServerEnv, type ServerEnv } from '@cloudnest/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export function createWorkerConfig(raw: Record<string, string | undefined>): ServerEnv {
  return parseServerEnv(raw);
}

export function startWorker() {
  const env = createWorkerConfig(process.env);
  console.log(
    `[cloudnest-worker] ready (concurrency=${env.BUILD_CONCURRENCY}, timeoutMs=${env.BUILD_TIMEOUT_MS}, image=${env.BUILD_SANDBOX_IMAGE})`,
  );

  const timer = setInterval(() => {
    // Heartbeat keeps Phase 0 worker alive until BullMQ queues are wired in Phase 1/6.
  }, 60_000);

  const shutdown = (signal: string) => {
    console.log(`[cloudnest-worker] received ${signal}, shutting down`);
    clearInterval(timer);
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

const isEntrypoint =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isEntrypoint) {
  startWorker();
}
