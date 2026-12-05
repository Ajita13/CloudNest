import { describe, expect, it, vi } from 'vitest';
import { AppConfigService } from '../../config/app-config.module';
import { StorageService } from './storage.module';

describe('StorageService', () => {
  it('configures bucket from env and handles ping errors cleanly', async () => {
    const config = new AppConfigService({ S3_BUCKET: 'test-bucket' });
    const storage = new StorageService(config);

    expect(storage.bucket).toBe('test-bucket');
    vi.spyOn(storage.client, 'send').mockRejectedValueOnce(new Error('offline') as never);
    expect(await storage.ping()).toBe(false);
  });
});
