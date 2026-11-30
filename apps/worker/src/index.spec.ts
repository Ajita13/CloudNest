import { describe, expect, it } from 'vitest';
import { createWorkerConfig } from './index.js';

describe('@cloudnest/worker config', () => {
  it('loads default worker concurrency and timeout', () => {
    const cfg = createWorkerConfig({});
    expect(cfg.BUILD_CONCURRENCY).toBe(2);
    expect(cfg.BUILD_TIMEOUT_MS).toBe(180000);
  });
});
