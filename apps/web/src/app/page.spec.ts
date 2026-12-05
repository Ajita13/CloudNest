import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { FirebaseError } from 'firebase/app';
import JSZip from 'jszip';
import { ACCENT_COLOR_PRESETS, GB, MB, PLAN_CATALOG, PLAN_LIMITS } from '@/lib/constants/plans';
import { compileBuilderToFiles, sanitizeHref } from '@/lib/builder/compiler';
import { createInitialBuilderDocument } from '@/lib/builder/defaults';
import { optimizeDeploymentAsset } from '@/lib/deploy/optimize';
import { getClientEnv, isFirebaseClientConfigured } from '@/lib/env';
import {
  getMonacoLanguage,
  normalizeRelativeFilePath,
  validateProjectFile,
} from '@/lib/files/validation';
import { extractValidatedZipEntries } from '@/lib/files/zip-extract';
import { getAuthErrorMessage } from '@/lib/firebase/auth-errors';
import { verifyFirebaseTokenInEdge } from '@/lib/firebase/edge-verify';
import {
  activityLogDocSchema,
  apiKeyDocSchema,
  notificationDocSchema,
  projectDocSchema,
  slugSchema,
  userDocSchema,
} from '@/lib/schemas/firestore';
import { createProjectInputSchema, updateProjectInputSchema } from '@/lib/schemas/projects';
import { formatBytes } from '@/lib/utils/format';
import { isReservedSlug, slugifyProjectName } from '@/lib/utils/slug';
import { cloneTemplateInputSchema, TEMPLATE_CATEGORIES } from '@/lib/schemas/templates';
import { BUILT_IN_TEMPLATES, getCompiledTemplateFiles } from '@/lib/templates/catalog';
import { buildDnsInstructions, normalizeCustomDomain } from '@/lib/domains/dns';
import { extractGitHubRepoArchive, verifyGitHubWebhookSignature } from '@/lib/github/archive';
import {
  computeDailyVisitorHash,
  detectBrowserName,
  detectDeviceCategory,
  normalizeReferrerHost,
  normalizeTrackedPath,
} from '@/lib/analytics/parse';
import { injectTrackingScript } from '@/lib/analytics/tracker-script';
import { extractSubdomainSlug } from '@/middleware';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { buildSiteSecurityHeaders } from '@/lib/security/headers';
import { buildRateLimitHeaders, checkRateLimit } from '@/lib/security/rate-limit';
import {
  buildPublicSiteUrl,
  isBlockedOnUserSiteOrigin,
  isDedicatedSitesOriginHost,
} from '@/lib/security/origin-isolation';
import {
  DEV_FALLBACK_AES_SEED,
  decryptAesGcmWithCandidateSeeds,
  encryptAesGcmWithSeed,
  resolveEncryptionSeed,
} from '@/lib/crypto/aes-gcm';
import {
  buildDeploymentDiagnosisPrompt,
  sanitizeLogTextForAi,
} from '@/lib/ai/gemini-deploy-assistant';
import { useBuilderStore } from '@/store/use-builder-store';

describe('CloudNest foundation, auth, projects & files contracts', () => {
  it('validates default client env without throwing when Firebase vars are unset', () => {
    const env = getClientEnv();
    expect(env.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    expect(env.NEXT_PUBLIC_ROOT_DOMAIN).toBe('cloudnest.app');
    expect(typeof isFirebaseClientConfigured(env)).toBe('boolean');
  });

  it('enforces URL-safe project slugs and slugification', () => {
    expect(slugSchema.safeParse('my-portfolio-2026').success).toBe(true);
    expect(slugSchema.safeParse('ab').success).toBe(false);
    expect(slugSchema.safeParse('Invalid Slug!').success).toBe(false);
    expect(slugifyProjectName('Aurora Design Studio!')).toBe('aurora-design-studio');
    expect(isReservedSlug('dashboard')).toBe(true);
    expect(isReservedSlug('aurora-studio')).toBe(false);
  });

  it('enforces Free 500MB and Pro 10GB storage quotas', () => {
    expect(PLAN_LIMITS.free.maxStorageBytes).toBe(500 * MB);
    expect(PLAN_LIMITS.pro.maxStorageBytes).toBe(10 * GB);
  });

  it('validates user and project Firestore document contracts', () => {
    const now = new Date().toISOString();
    const user = userDocSchema.parse({
      uid: 'user_123',
      name: 'Creator',
      email: 'creator@example.com',
      photoURL: null,
      defaultTheme: 'dark',
      plan: 'free',
      storageUsed: 0,
      limits: PLAN_LIMITS.free,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    });
    expect(user.plan).toBe('free');

    const project = projectDocSchema.parse({
      id: 'proj_123',
      ownerId: user.uid,
      name: 'Starter Site',
      slug: 'starter-site',
      description: 'Personal site',
      sourceType: 'template',
      framework: 'next-export',
      templateId: 'saas-starter',
      githubRepo: null,
      builderState: null,
      activeDeploymentId: null,
      latestDeploymentId: null,
      status: 'draft',
      liveUrl: '/s/starter-site',
      thumbnailUrl: null,
      totalBytes: 0,
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    });
    expect(project.status).toBe('draft');
    expect(project.framework).toBe('next-export');
  });

  it('validates create and update project payloads with Zod', () => {
    const valid = createProjectInputSchema.safeParse({
      name: 'My Cloud Portfolio',
      slug: 'my-cloud-portfolio',
      sourceType: 'blank',
      framework: 'vite',
    });
    expect(valid.success).toBe(true);

    const emptyUpdate = updateProjectInputSchema.safeParse({});
    expect(emptyUpdate.success).toBe(false);
  });

  it('sanitizes file paths, validates allowed web files, and blocks dangerous files', () => {
    expect(normalizeRelativeFilePath('assets\\hero.png')).toBe('assets/hero.png');
    expect(normalizeRelativeFilePath('../../etc/passwd')).toBeNull();
    expect(normalizeRelativeFilePath('.git/config')).toBeNull();

    const htmlOk = validateProjectFile('index.html', 1200);
    expect(htmlOk.ok).toBe(true);
    if (htmlOk.ok) {
      expect(htmlOk.file.isText).toBe(true);
    }

    const exeBlocked = validateProjectFile('malware.exe', 100);
    expect(exeBlocked.ok).toBe(false);

    const envBlocked = validateProjectFile('.env.local', 50);
    expect(envBlocked.ok).toBe(false);

    const oversized = validateProjectFile('hero.png', 30 * MB);
    expect(oversized.ok).toBe(false);

    expect(getMonacoLanguage('src/app.tsx')).toBe('typescript');
    expect(getMonacoLanguage('styles/site.css')).toBe('css');
  });

  it('extracts valid files from ZIP archives, requires index.html when requested, and blocks zip bombs pre-decompression', async () => {
    const zip = new JSZip();
    zip.file('dist/index.html', '<h1>Hello</h1>');
    zip.file('dist/styles.css', 'body { color: white; }');
    zip.file('dist/hack.php', '<?php echo 1; ?>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const extracted = await extractValidatedZipEntries(buffer, { requireIndexHtml: true });
    expect(extracted.entries.map((e) => e.file.path)).toEqual(['index.html', 'styles.css']);
    expect(extracted.rejected).toHaveLength(1);
    expect(extracted.rejected[0]?.path).toBe('hack.php');

    const missingIndexZip = new JSZip();
    missingIndexZip.file('styles.css', 'body { color: black; }');
    const missingIndexBuf = await missingIndexZip.generateAsync({ type: 'nodebuffer' });
    await expect(
      extractValidatedZipEntries(missingIndexBuf, { requireIndexHtml: true }),
    ).rejects.toThrow(/root index\.html/i);

    // Zero-filled compressible payload (> 25 MB per-file or > 100:1 ratio) triggers pre-decompression guard
    const bombZip = new JSZip();
    bombZip.file('index.html', '<h1>OK</h1>');
    bombZip.file('huge.txt', Buffer.alloc(26 * 1024 * 1024, 65));
    const bombBuffer = await bombZip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });
    await expect(
      extractValidatedZipEntries(bombBuffer, { requireIndexHtml: true }),
    ).rejects.toThrow(/25 MB|zip-bomb|safety limit/i);
  });

  it('maps Firebase popup and network errors to user-friendly toast messages', () => {
    expect(getAuthErrorMessage(new FirebaseError('auth/popup-closed-by-user', 'Closed'))).toContain(
      'popup was closed',
    );
    expect(
      getAuthErrorMessage(new FirebaseError('auth/network-request-failed', 'Offline')),
    ).toContain('Network error');
  });

  it('rejects missing or malformed tokens in Edge verification', async () => {
    expect(await verifyFirebaseTokenInEdge('', 'demo-project')).toBeNull();
    expect(await verifyFirebaseTokenInEdge('not.a.valid.jwt', 'demo-project')).toBeNull();
    expect(await verifyFirebaseTokenInEdge('abc.def.ghi', undefined)).toBeNull();
  });

  it('formats storage byte counts accurately', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(500 * MB)).toBe('500.0 MB');
  });

  it('compiles multi-page builder state into clean HTML/CSS and escapes unsafe content', () => {
    const doc = createInitialBuilderDocument('Aurora <script>alert(1)</script>');
    doc.pages[0]!.seo = {
      title: 'Aurora Home',
      description: 'Cloud site description',
      ogImageUrl: 'https://example.com/og.png',
    };
    doc.pages.push({
      id: 'page_about',
      name: 'About',
      path: '/about',
      seo: { title: 'About Aurora', description: '', ogImageUrl: '' },
      blocks: [],
    });

    const files = compileBuilderToFiles(doc);
    expect(files.map((f) => f.relativePath)).toEqual(['styles.css', 'index.html', 'about.html']);

    const indexHtml = files[1]!.content;
    expect(indexHtml).toContain('<title>Aurora Home</title>');
    expect(indexHtml).toContain('property="og:image" content="https://example.com/og.png"');
    expect(indexHtml).not.toContain('<script>alert(1)</script>');
    expect(sanitizeHref('javascript:alert(1)')).toBe('#');
  });

  it('supports adding, reordering, and undoing/redoing blocks in builder store', () => {
    const store = useBuilderStore.getState();
    store.initDocument('proj_1', 'Test Site', null);
    const initialCount = useBuilderStore.getState().document.pages[0]!.blocks.length;

    store.addBlock('pricing');
    expect(useBuilderStore.getState().document.pages[0]!.blocks.length).toBe(initialCount + 1);

    store.undo();
    expect(useBuilderStore.getState().document.pages[0]!.blocks.length).toBe(initialCount);

    store.redo();
    expect(useBuilderStore.getState().document.pages[0]!.blocks.length).toBe(initialCount + 1);
  });

  it('provides 10+ responsive templates covering all required categories', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(10);
    const categoriesPresent = new Set(BUILT_IN_TEMPLATES.map((t) => t.category));
    for (const category of TEMPLATE_CATEGORIES) {
      expect(categoriesPresent.has(category)).toBe(true);
    }

    for (const tpl of BUILT_IN_TEMPLATES) {
      const files = getCompiledTemplateFiles(tpl);
      expect(files.some((f) => f.relativePath === 'index.html')).toBe(true);
      expect(files.some((f) => f.relativePath === 'styles.css')).toBe(true);
      expect(files.some((f) => f.relativePath === 'preview.svg')).toBe(true);
    }

    expect(
      cloneTemplateInputSchema.safeParse({
        name: 'My Portfolio',
        slug: 'my-portfolio',
      }).success,
    ).toBe(true);
    expect(
      cloneTemplateInputSchema.parse({
        name: 'Live Portfolio',
        slug: 'live-portfolio',
        deployImmediately: true,
      }).deployImmediately,
    ).toBe(true);
  });

  it('optimizes HTML, CSS, JS, and SVG deployment assets', () => {
    const html = Buffer.from('<!-- comment -->\n<div>   <span>Hello</span>  </div>\n');
    const htmlOut = optimizeDeploymentAsset('index.html', html);
    expect(htmlOut.buffer.toString('utf-8')).toBe('<div><span>Hello</span></div>');
    expect(htmlOut.savedBytes).toBeGreaterThan(0);

    const css = Buffer.from('/* comment */\nbody { color: red; }\n');
    const cssOut = optimizeDeploymentAsset('styles.css', css);
    expect(cssOut.buffer.toString('utf-8')).toBe('body{color:red}');

    const svg = Buffer.from('<svg>\n  <!-- c -->  <rect />\n</svg>');
    const svgOut = optimizeDeploymentAsset('logo.svg', svg);
    expect(svgOut.buffer.toString('utf-8')).toBe('<svg><rect /></svg>');
  });

  it('extracts subdomain slugs for local .localhost and production wildcard hosts', () => {
    expect(extractSubdomainSlug('aurora-studio.localhost:3000')).toBe('aurora-studio');
    expect(extractSubdomainSlug('aurora-studio.cloudnest.app')).toBe('aurora-studio');
    expect(extractSubdomainSlug('www.cloudnest.app')).toBeNull();
    expect(extractSubdomainSlug('cloudnest.app')).toBeNull();
    expect(extractSubdomainSlug('localhost:3000')).toBeNull();
  });

  it('verifies GitHub webhook HMAC-SHA256 signatures and extracts build output folders', async () => {
    const body = JSON.stringify({ ref: 'refs/heads/main' });
    const secret = 'test-webhook-secret';
    const validSig = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

    expect(verifyGitHubWebhookSignature(body, validSig, secret)).toBe(true);
    expect(verifyGitHubWebhookSignature(body, 'sha256=0000', secret)).toBe(false);
    expect(verifyGitHubWebhookSignature(body, validSig, undefined)).toBe(false);

    const zip = new JSZip();
    zip.file('acme-site-abc123/README.md', '# Ignore me outside dist');
    zip.file('acme-site-abc123/dist/index.html', '<h1>From GitHub</h1>');
    zip.file('acme-site-abc123/dist/.env', 'SECRET=1');
    const buf = await zip.generateAsync({ type: 'nodebuffer' });

    const extracted = await extractGitHubRepoArchive(buf, 'dist');
    expect(extracted.entries.map((e) => e.file.path)).toEqual(['index.html']);
    expect(extracted.rejected).toHaveLength(1);
    expect(extracted.rejected[0]?.path).toBe('.env');

    const noIndexBuf = await (async () => {
      const z2 = new JSZip();
      z2.file('acme-site-abc123/dist/styles.css', 'body{}');
      return z2.generateAsync({ type: 'nodebuffer' });
    })();
    await expect(extractGitHubRepoArchive(noIndexBuf, 'dist')).rejects.toThrow(/index\.html/i);
  });

  it('normalizes custom domains and builds DNS instructions for apex and subdomains', () => {
    const sub = normalizeCustomDomain('https://App.Example.com/hello');
    expect(sub).toEqual({ ok: true, hostname: 'app.example.com' });

    const reserved = normalizeCustomDomain('my-site.cloudnest.app');
    expect(reserved.ok).toBe(false);

    const subRecords = buildDnsInstructions('app.example.com', 'tok-123', 'cname.cloudnest.app');
    expect(subRecords.map((r) => r.recordType)).toEqual(['TXT', 'CNAME']);

    const apexRecords = buildDnsInstructions('example.com', 'tok-123', 'cname.cloudnest.app');
    expect(apexRecords.map((r) => r.recordType)).toEqual(['TXT', 'A']);
  });

  it('parses analytics metadata privacy-first and injects tracker snippet once', () => {
    expect(
      detectDeviceCategory('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile'),
    ).toBe('mobile');
    expect(detectDeviceCategory('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('tablet');
    expect(detectDeviceCategory('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 1440)).toBe('desktop');

    expect(detectBrowserName('Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0')).toBe(
      'Edge',
    );
    expect(detectBrowserName('Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36')).toBe('Chrome');
    expect(detectBrowserName('Mozilla/5.0 Firefox/121.0')).toBe('Firefox');

    expect(normalizeReferrerHost('https://www.google.com/search?q=cloudnest', 'demo')).toBe(
      'google.com',
    );
    expect(normalizeReferrerHost('https://demo.cloudnest.app/about', 'demo')).toBe('Direct');

    expect(normalizeTrackedPath('/s/demo/pricing?utm=1', 'demo')).toBe('/pricing');
    expect(normalizeTrackedPath('/s/demo', 'demo')).toBe('/');

    const h1 = computeDailyVisitorHash('1.2.3.4', 'UA', '2026-12-01');
    const h2 = computeDailyVisitorHash('1.2.3.4', 'UA', '2026-12-02');
    expect(h1).toHaveLength(16);
    expect(h1).not.toBe(h2);

    const html = '<html><body><h1>Hello</h1></body></html>';
    const injectedOnce = injectTrackingScript(html, 'demo-site');
    expect(injectedOnce).toContain('data-cloudnest-analytics="1"');
    expect(injectedOnce).toContain('/api/track');
    expect(injectedOnce).toContain('"demo-site"');
    expect(injectTrackingScript(injectedOnce, 'demo-site')).toBe(injectedOnce);
  });

  it('validates plan catalog, accent presets, API keys, notifications, and activity logs', () => {
    expect(PLAN_CATALOG.map((p) => p.id)).toEqual(['free', 'pro', 'team']);
    expect(Object.keys(ACCENT_COLOR_PRESETS)).toEqual([
      'blue',
      'violet',
      'emerald',
      'amber',
      'rose',
    ]);

    const now = new Date().toISOString();
    const keyDoc = apiKeyDocSchema.parse({
      id: 'key_1',
      userId: 'user_1',
      name: 'CI Token',
      prefix: 'cn_live_123456...',
      tokenHash: 'a'.repeat(64),
      scope: 'deploy',
      createdAt: now,
    });
    expect(keyDoc.scope).toBe('deploy');

    const notifDoc = notificationDocSchema.parse({
      id: 'notif_1',
      userId: 'user_1',
      type: 'deploy_live',
      title: 'Site v3 is live',
      message: 'Deployed to /s/demo',
      createdAt: now,
    });
    expect(notifDoc.read).toBe(false);

    const activityDoc = activityLogDocSchema.parse({
      id: 'act_1',
      userId: 'user_1',
      action: 'billing.plan_updated',
      resourceType: 'billing',
      resourceName: 'PRO Plan',
      createdAt: now,
    });
    expect(activityDoc.resourceType).toBe('billing');
  });

  it('enforces sliding-window rate limits, CSRF origin validation, and site CSP isolation headers', () => {
    const t0 = 1_700_000_000_000;
    const first = checkRateLimit('ip-1:/api/deploy', { limit: 2, windowMs: 60_000 }, t0);
    const second = checkRateLimit('ip-1:/api/deploy', { limit: 2, windowMs: 60_000 }, t0 + 1000);
    const blocked = checkRateLimit('ip-1:/api/deploy', { limit: 2, windowMs: 60_000 }, t0 + 2000);

    expect(first.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(blocked.allowed).toBe(false);
    expect(buildRateLimitHeaders(blocked)['Retry-After']).toBeDefined();

    const recovered = checkRateLimit(
      'ip-1:/api/deploy',
      { limit: 2, windowMs: 60_000 },
      t0 + 61_000,
    );
    expect(recovered.allowed).toBe(true);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/projects',
        hostHeader: 'localhost:3000',
        originHeader: 'http://localhost:3000',
        refererHeader: null,
      }).ok,
    ).toBe(true);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/projects',
        hostHeader: 'localhost:3000',
        originHeader: 'https://evil.example',
        refererHeader: null,
      }).ok,
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/projects',
        hostHeader: 'localhost:3000',
        originHeader: 'http://localhost:3000',
        refererHeader: 'http://localhost:3000/s/evil-site',
      }).ok,
    ).toBe(false);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/webhooks/github',
        hostHeader: 'cloudnest.app',
        originHeader: 'https://github.com',
        refererHeader: null,
      }).ok,
    ).toBe(true);

    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/projects',
        hostHeader: 'cloudnest-preview.vercel.app',
        originHeader: 'https://cloudnest-preview.vercel.app',
        refererHeader: null,
        vercelUrl: 'cloudnest-preview.vercel.app',
      }).ok,
    ).toBe(true);

    const previewHeaders = buildSiteSecurityHeaders({ isPreviewIframe: true });
    expect(previewHeaders['Content-Security-Policy']).toContain("connect-src 'none'");
    expect(previewHeaders['X-Content-Type-Options']).toBe('nosniff');
  });

  it('redacts tokens, keys, and local paths before sending deployment logs to Gemini AI', () => {
    const dirty = [
      'Error deploying with FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----"',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYifQ.signature123',
      'GEMINI_API_KEY=AIzaSyDummyFirebaseKeyExample1234567890',
      'GitHub token ghp_1234567890abcdefghijklmnop failed at C:\\Users\\krish\\secret\\index.html',
    ].join('\n');

    const sanitized = sanitizeLogTextForAi(dirty);
    expect(sanitized).not.toContain('BEGIN PRIVATE KEY');
    expect(sanitized).not.toContain('AIzaSy');
    expect(sanitized).not.toContain('ghp_1234567890');
    expect(sanitized).not.toContain('eyJhbGci');
    expect(sanitized).not.toContain('Users\\krish');
    expect(sanitized).toContain('[REDACTED');

    const prompt = buildDeploymentDiagnosisPrompt({
      projectName: 'Demo Site',
      framework: 'static',
      sourceType: 'zip',
      errorMessage: 'Missing root index.html',
      logs: [{ ts: new Date().toISOString(), level: 'error', message: dirty }],
    });
    expect(prompt).toContain('Missing root index.html');
    expect(prompt).not.toContain('ghp_1234567890');
  });

  it('requires ENV_ENCRYPTION_KEY in production while decrypting legacy encrypted secrets', () => {
    expect(() =>
      resolveEncryptionSeed({
        nodeEnv: 'production',
        envEncryptionKey: undefined,
        adminPrivateKey: 'legacy-admin-key-material',
      }),
    ).toThrow(/ENV_ENCRYPTION_KEY is required in production/i);

    expect(() =>
      resolveEncryptionSeed({
        nodeEnv: 'production',
        envEncryptionKey: 'too-short',
      }),
    ).toThrow(/at least 16 characters/i);

    const newKey = resolveEncryptionSeed({
      nodeEnv: 'production',
      envEncryptionKey: 'prod-encryption-secret-at-least-32-chars',
    });
    expect(newKey).toBe('prod-encryption-secret-at-least-32-chars');

    // Simulate legacy secret encrypted with dev fallback before ENV_ENCRYPTION_KEY was added
    const legacyPayload = encryptAesGcmWithSeed('gho_legacy_oauth_token', DEV_FALLBACK_AES_SEED);
    const recovered = decryptAesGcmWithCandidateSeeds(legacyPayload, [
      newKey,
      DEV_FALLBACK_AES_SEED,
    ]);
    expect(recovered).toBe('gho_legacy_oauth_token');
  });

  it('isolates dedicated user-site origins and keeps Referrer-Policy working on served sites', () => {
    expect(
      isDedicatedSitesOriginHost({
        hostHeader: 'sites.cloudnest.vercel.app',
        sitesOrigin: 'https://sites.cloudnest.vercel.app',
        appUrl: 'https://cloudnest.vercel.app',
      }),
    ).toBe(true);

    expect(
      isDedicatedSitesOriginHost({
        hostHeader: 'cloudnest.vercel.app',
        sitesOrigin: 'https://sites.cloudnest.vercel.app',
        appUrl: 'https://cloudnest.vercel.app',
      }),
    ).toBe(false);

    expect(isBlockedOnUserSiteOrigin('/dashboard')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/dashboard/projects')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/login')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/api/projects')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/api/deployments/dep_1/rollback')).toBe(true);
    expect(isBlockedOnUserSiteOrigin('/api/track')).toBe(false);
    expect(isBlockedOnUserSiteOrigin('/api/health')).toBe(false);
    expect(isBlockedOnUserSiteOrigin('/s/my-site')).toBe(false);

    expect(buildPublicSiteUrl('aurora-studio', 'https://sites.cloudnest.vercel.app/')).toBe(
      'https://sites.cloudnest.vercel.app/s/aurora-studio',
    );
    expect(buildPublicSiteUrl('aurora-studio', '')).toBe('/s/aurora-studio');

    const siteHeaders = buildSiteSecurityHeaders({ isPreviewIframe: false });
    expect(siteHeaders['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(buildSiteSecurityHeaders({ isPreviewIframe: true })['Referrer-Policy']).toBe(
      'same-origin',
    );
  });

  it('requires root index.html in strict ZIP uploads and blocks Firestore/Storage public-read bypasses', async () => {
    const zipNoIndex = new JSZip();
    zipNoIndex.file('styles/app.css', 'body { color: red; }');
    const zipBuffer = await zipNoIndex.generateAsync({ type: 'nodebuffer' });

    await expect(extractValidatedZipEntries(zipBuffer, { requireIndexHtml: true })).rejects.toThrow(
      /index\.html/i,
    );

    const firestoreRules = readFileSync(resolvePath(process.cwd(), 'firestore.rules'), 'utf8');
    expect(firestoreRules).toContain('allow create, delete: if false;');
    expect(firestoreRules).toMatch(/match \/projects\/\{projectId\}[\s\S]*allow write: if false;/);
    expect(firestoreRules).toMatch(
      /match \/api_keys\/\{keyId\}[\s\S]*allow read, write: if false;/,
    );
    expect(firestoreRules).toMatch(
      /match \/projectEnvVars\/\{varId\}[\s\S]*allow read, write: if false;/,
    );

    const storageRules = readFileSync(resolvePath(process.cwd(), 'storage.rules'), 'utf8');
    expect(storageRules).not.toContain('|| true');
    expect(storageRules).toContain('match /users/{ownerId}/staging/{projectId}/{uploadFile}');
    expect(storageRules).toMatch(
      /match \/users\/\{ownerId\}\/projects\/\{projectId\}\/\{allPaths=\*\*\}[\s\S]*allow write: if false;/,
    );
  });

  it('enforces per-user AI rate limiting window', () => {
    const key = `ai:test-user-${Date.now()}`;
    const cfg = { limit: 10, windowMs: 3_600_000 };
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit(key, cfg, 1_000_000 + i).allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, cfg, 1_000_020);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(checkRateLimit(key, cfg, 1_000_000 + 3_600_005).allowed).toBe(true);
  });
});
