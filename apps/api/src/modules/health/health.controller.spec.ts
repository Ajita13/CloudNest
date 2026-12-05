import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { AppConfigService } from '../../config/app-config.module';
import type { PrismaService } from '../prisma/prisma.module';
import type { RedisService } from '../redis/redis.module';
import type { StorageService } from '../storage/storage.module';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const config = new AppConfigService({});

  it('returns status ok for /health', () => {
    const controller = new HealthController(
      config,
      {} as PrismaService,
      {} as RedisService,
      {} as StorageService,
    );
    const res = controller.getHealth();
    expect(res.status).toBe('ok');
    expect(res.service).toBe('cloudnest-api');
  });

  it('returns 200 ready when all dependencies respond', async () => {
    const prisma = { ping: vi.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const redis = { ping: vi.fn().mockResolvedValue(true) } as unknown as RedisService;
    const storage = { ping: vi.fn().mockResolvedValue(true) } as unknown as StorageService;

    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res = { status } as unknown as Response;

    const controller = new HealthController(config, prisma, redis, storage);
    await controller.getReady(res);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ready',
        checks: { database: 'up', redis: 'up', storage: 'up' },
      }),
    );
  });

  it('returns 503 degraded when any dependency is down', async () => {
    const prisma = { ping: vi.fn().mockResolvedValue(false) } as unknown as PrismaService;
    const redis = { ping: vi.fn().mockResolvedValue(true) } as unknown as RedisService;
    const storage = { ping: vi.fn().mockResolvedValue(true) } as unknown as StorageService;

    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res = { status } as unknown as Response;

    const controller = new HealthController(config, prisma, redis, storage);
    await controller.getReady(res);

    expect(status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'degraded',
        checks: { database: 'down', redis: 'up', storage: 'up' },
      }),
    );
  });
});
