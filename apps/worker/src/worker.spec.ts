import { describe, expect, it, vi } from 'vitest';
import { createWorkerConfig, runWorkerTick } from './index.js';

describe('@cloudnest/worker runner', () => {
  it('parses worker configuration with default zero-budget limits', () => {
    const cfg = createWorkerConfig({ NODE_ENV: 'test' });
    expect(cfg.BUILD_CONCURRENCY).toBeGreaterThan(0);
    expect(cfg.BUILD_TIMEOUT_MS).toBeGreaterThan(0);
  });

  it('skips cleanly when BUILD_WORKER_TOKEN is not configured', async () => {
    const res = await runWorkerTick({
      workerId: 'worker-test-1',
      internalApiUrl: 'http://127.0.0.1:3000',
    });
    expect(res.status).toBe('skipped');
  });

  it('dispatches authenticated worker tick and reports processed job and reclaimed leases', async () => {
    const mockFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            idle: false,
            processedJobId: 'job_abc123',
            reclaimed: ['job_stale_1'],
            deadLettered: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    ) as unknown as typeof fetch;

    const res = await runWorkerTick({
      workerId: 'worker-test-2',
      internalApiUrl: 'http://127.0.0.1:3000',
      workerToken: 'secret-worker-token',
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      status: 'processed',
      processedJobId: 'job_abc123',
      reclaimedCount: 1,
      deadLetteredCount: 0,
    });
  });

  it('handles HTTP errors without throwing so worker loop stays resilient', async () => {
    const mockFetch = vi.fn(
      async () => new Response('Unavailable', { status: 503 }),
    ) as unknown as typeof fetch;

    const res = await runWorkerTick({
      workerId: 'worker-test-3',
      internalApiUrl: 'http://127.0.0.1:3000',
      workerToken: 'secret-worker-token',
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe('error');
    expect(res.error).toContain('503');
  });
});
