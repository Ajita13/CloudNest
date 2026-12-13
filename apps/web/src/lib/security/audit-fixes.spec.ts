import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { hasRequiredApiKeyScope } from '@/lib/firebase/account';
import { isBlockedOnUserSiteOrigin } from '@/lib/security/origin-isolation';
import { PLAN_CATALOG, PLAN_LIMITS } from '@/lib/constants/plans';

describe('Senior audit security & API contract fixes', () => {
  it('returns HTTP 400 InvalidJsonBodyError for malformed JSON requests', async () => {
    const badReq = new Request('http://localhost:3000/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });

    await expect(parseJsonBody(badReq)).rejects.toBeInstanceOf(InvalidJsonBodyError);

    const goodReq = new Request('http://localhost:3000/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true }),
    });
    await expect(parseJsonBody(goodReq)).resolves.toEqual({ ok: true });
  });

  it('enforces hierarchical API key permission scopes (read < deploy < full)', () => {
    expect(hasRequiredApiKeyScope('read', 'read')).toBe(true);
    expect(hasRequiredApiKeyScope('read', 'deploy')).toBe(false);
    expect(hasRequiredApiKeyScope('read', 'full')).toBe(false);

    expect(hasRequiredApiKeyScope('deploy', 'read')).toBe(true);
    expect(hasRequiredApiKeyScope('deploy', 'deploy')).toBe(true);
    expect(hasRequiredApiKeyScope('deploy', 'full')).toBe(false);

    expect(hasRequiredApiKeyScope('full', 'read')).toBe(true);
    expect(hasRequiredApiKeyScope('full', 'deploy')).toBe(true);
    expect(hasRequiredApiKeyScope('full', 'full')).toBe(true);
  });

  it('isolates private workspace APIs while allowing public site endpoints on site origins', () => {
    expect(isBlockedOnUserSiteOrigin('/api/projects')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/api/settings/api-keys')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/dashboard/projects')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/api/forms/submit')).toBe(false);
    expect(isBlockedOnUserSiteOrigin('/api/track')).toBe(false);
  });

  it('keeps marketing plan catalog aligned with enforced plan quotas', () => {
    const freeCatalog = PLAN_CATALOG.find((p) => p.id === 'free')!;
    const proCatalog = PLAN_CATALOG.find((p) => p.id === 'pro')!;
    const teamCatalog = PLAN_CATALOG.find((p) => p.id === 'team')!;

    expect(freeCatalog.features.join(' ')).toContain(String(PLAN_LIMITS.free.maxProjects));
    expect(freeCatalog.features.join(' ')).toContain('500 MB');
    expect(proCatalog.features.join(' ')).toContain(String(PLAN_LIMITS.pro.maxProjects));
    expect(proCatalog.features.join(' ')).toContain(String(PLAN_LIMITS.pro.maxCustomDomains));
    expect(teamCatalog.features.join(' ')).toContain(String(PLAN_LIMITS.team.maxProjects));
    expect(teamCatalog.features.join(' ')).toContain(String(PLAN_LIMITS.team.maxCustomDomains));
  });
});
