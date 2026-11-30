import { describe, expect, it } from 'vitest';
import { parseServerEnv, parseWebEnv } from './env.js';

describe('Zod environment validation', () => {
  it('parses valid default server environment', () => {
    const env = parseServerEnv({});
    expect(env.APP_NAME).toBe('CloudNest');
    expect(env.API_PORT).toBe(4000);
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
  });

  it('rejects malformed ENCRYPTION_MASTER_KEY', () => {
    expect(() =>
      parseServerEnv({
        ENCRYPTION_MASTER_KEY: 'too-short',
      }),
    ).toThrow(/ENCRYPTION_MASTER_KEY/);
  });

  it('parses valid web environment defaults', () => {
    const webEnv = parseWebEnv({});
    expect(webEnv.NEXT_PUBLIC_API_URL).toBe('http://localhost:4000');
  });
});
