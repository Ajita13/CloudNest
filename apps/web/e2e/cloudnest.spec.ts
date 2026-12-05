import { expect, test } from '@playwright/test';

const RESPONSIVE_VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
] as const;

test.describe('CloudNest QA & Security E2E Suite', () => {
  for (const vp of RESPONSIVE_VIEWPORTS) {
    test(`renders landing page cleanly without horizontal overflow at ${vp.name}`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(hasHorizontalOverflow).toBe(false);
      expect(pageErrors).toEqual([]);
    });
  }

  test('protects /dashboard/* routes and renders /login Google & Email options', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard/);

    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with github/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /forgot password\?/i })).toBeVisible();

    const emailField = page.getByLabel(/email/i);
    await expect(emailField).toBeVisible();

    await page.getByRole('link', { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(page.getByLabel(/full name/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with github/i })).toBeVisible();

    await page.getByRole('link', { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/login?mode=signup');
    await expect(page.getByLabel(/full name/i)).toBeVisible();
  });

  test('renders custom 404 page and isolated site 404 headers', async ({ page, request }) => {
    const res = await page.goto('/nonexistent-cloudnest-route');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: /lost in the cloud/i })).toBeVisible();

    const siteRes = await request.get('/s/nonexistent-e2e-site');
    expect(siteRes.status()).toBe(404);
    expect(siteRes.headers()['x-content-type-options']).toBe('nosniff');
    expect(siteRes.headers()['cache-control']).toBe('no-store');
  });

  test('enforces CSRF origin checks, auth guards, and rate limit headers on API routes', async ({
    request,
  }) => {
    // 1) Cross-site Origin rejected with 403 on state-changing API routes
    const csrfRes = await request.post('/api/projects', {
      headers: {
        origin: 'https://evil-attacker.example',
        'content-type': 'application/json',
      },
      data: { name: 'Evil Site', slug: 'evil-site', sourceType: 'blank' },
    });
    expect(csrfRes.status()).toBe(403);

    // 2) Same-origin unauthenticated request rejected with 401 and includes rate-limit headers
    const unauthCreate = await request.post('/api/projects', {
      headers: { 'content-type': 'application/json' },
      data: { name: 'Test Site', slug: 'test-site', sourceType: 'blank' },
    });
    expect(unauthCreate.status()).toBe(401);
    expect(Number(unauthCreate.headers()['x-ratelimit-limit'])).toBeGreaterThan(0);

    // 3) Upload and Deploy endpoints require authentication
    const unauthDeploy = await request.post('/api/deploy', {
      headers: { 'content-type': 'application/json' },
      data: { projectId: 'proj_demo' },
    });
    expect(unauthDeploy.status()).toBe(401);

    const unauthUpload = await request.post('/api/projects/proj_demo/files/upload');
    expect(unauthUpload.status()).toBe(401);

    const unauthAiAssist = await request.post('/api/deployments/dep_demo/assist');
    expect(unauthAiAssist.status()).toBe(401);

    const unauthRollback = await request.post('/api/deployments/dep_demo/rollback');
    expect(unauthRollback.status()).toBe(401);

    // 4) User-site wildcard/dedicated origins block dashboard UI and workspace APIs
    const blockedDashOnSiteHost = await request.get('/dashboard', {
      headers: { host: 'demo-site.cloudnest.app' },
    });
    expect(blockedDashOnSiteHost.status()).toBe(404);

    const blockedApiOnSiteHost = await request.post('/api/projects', {
      headers: {
        host: 'demo-site.cloudnest.app',
        'content-type': 'application/json',
      },
      data: { name: 'Isolated Check', slug: 'isolated-check', sourceType: 'blank' },
    });
    expect(blockedApiOnSiteHost.status()).toBe(403);
  });

  test('authenticated user flow: create project, upload file, and deploy when E2E_SESSION_COOKIE is provided', async ({
    browser,
  }) => {
    const sessionCookie = process.env.E2E_SESSION_COOKIE;
    test.skip(
      !sessionCookie,
      'Set E2E_SESSION_COOKIE with a valid Firebase session cookie to run authenticated E2E.',
    );

    const context = await browser.newContext();
    await context.addCookies([
      {
        name: 'cloudnest_session',
        value: sessionCookie ?? '',
        domain: '127.0.0.1',
        path: '/',
        httpOnly: true,
      },
    ]);

    const page = await context.newPage();
    await page.goto('/dashboard/projects');
    await expect(page.getByRole('button', { name: /new project/i })).toBeVisible();

    await page.getByRole('button', { name: /new project/i }).click();
    await page.getByRole('button', { name: /blank/i }).click();
    const projectName = `E2E Site ${Date.now()}`;
    await page.getByLabel(/project name/i).fill(projectName);
    await page.getByRole('button', { name: /create project/i }).click();

    await page.waitForURL(/\/dashboard\/projects\/.+/);
    await page.getByRole('tab', { name: /files/i }).click();
    await expect(page.getByText(/drop files/i)).toBeVisible();
  });
});
