import { describe, expect, it } from 'vitest';
import { AppConfigService } from './app-config.module';

describe('AppConfigService', () => {
  it('parses environment variables and splits CORS origins', () => {
    const config = new AppConfigService({
      CORS_ORIGINS: 'http://localhost:3000, https://cloudnest.app',
      API_PORT: '4100',
    });

    expect(config.get('API_PORT')).toBe(4100);
    expect(config.corsOrigins).toEqual(['http://localhost:3000', 'https://cloudnest.app']);
  });
});
