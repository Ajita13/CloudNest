import { describe, expect, it } from 'vitest';
import { parseWebEnv } from '@cloudnest/shared';

describe('@cloudnest/web env integration', () => {
  it('resolves default public API URL', () => {
    const env = parseWebEnv({});
    expect(env.NEXT_PUBLIC_API_URL).toBe('http://localhost:4000');
  });
});
