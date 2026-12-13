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
  assertProjectNotDeleting,
  deleteProjectRuntimeData,
  executeSafeProjectDeletion,
  type CleanupCollectionRef,
  type CleanupDb,
  type CleanupDocRef,
  type CleanupDocSnapshot,
  type CleanupQuerySnapshot,
} from '@/lib/firebase/project-cleanup';
import { aiProjectBlueprintSchema, SAFE_PUBLIC_SIGNUP_ROLES } from '@/lib/ai/blueprint-schema';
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

  it('updates navbar props in visual builder store, preserves them on reload, and compiles them into HTML', () => {
    const store = useBuilderStore.getState();
    store.initDocument('proj_nav_test', 'Sample Portfolio', null);

    const navbar = useBuilderStore.getState().document.pages[0]!.blocks[0]!;
    expect(navbar.type).toBe('navbar');
    expect(navbar.props.brand).toBe('Sample Portfolio');

    useBuilderStore.getState().updateBlockProps(navbar.id, {
      brand: 'Studio Horizon',
      ctaLabel: 'Book a Call',
      ctaHref: '#contact',
    });

    const updatedState = useBuilderStore.getState();
    expect(updatedState.isDirty).toBe(true);
    const updatedNavbar = updatedState.document.pages[0]!.blocks[0]!;
    expect(updatedNavbar.props.brand).toBe('Studio Horizon');
    expect(updatedNavbar.props.ctaLabel).toBe('Book a Call');
    expect(updatedNavbar.props.ctaHref).toBe('#contact');

    const snapshot = structuredClone(updatedState.document);
    useBuilderStore.getState().initDocument('proj_nav_test', 'Sample Portfolio', snapshot);
    const reloadedNavbar = useBuilderStore.getState().document.pages[0]!.blocks[0]!;
    expect(reloadedNavbar.props.brand).toBe('Studio Horizon');
    expect(reloadedNavbar.props.ctaLabel).toBe('Book a Call');

    const files = compileBuilderToFiles(snapshot);
    const indexHtml = files.find((f) => f.relativePath === 'index.html')?.content ?? '';
    expect(indexHtml).toContain('<a class="cn-brand" href="index.html">Studio Horizon</a>');
    expect(indexHtml).toContain('<a class="cn-btn cn-btn-primary" href="#contact">Book a Call</a>');
    expect(indexHtml).not.toContain('>Sample Portfolio</a>');
    expect(indexHtml).not.toContain('>Get Started</a>');
  });

  it('supports Technical Skills cards CRUD, black/white/red theme, persistence, and HTML/CSS export', () => {
    const store = useBuilderStore.getState();
    store.initDocument('proj_skills_test', 'Tech Portfolio', null);

    const initialDoc = useBuilderStore.getState().document;
    expect(initialDoc.theme.primaryColor).toBe('#E5142B');
    expect(initialDoc.theme.backgroundColor).toBe('#0B0B0E');
    expect(initialDoc.theme.surfaceColor).toBe('#101014');
    expect(initialDoc.theme.textColor).toBe('#FFFFFF');

    const featuresBlock = initialDoc.pages[0]!.blocks.find((b) => b.type === 'features')!;
    expect(featuresBlock).toBeDefined();
    expect(featuresBlock.props.heading).toBe('Technical Skills');

    const defaultItems = featuresBlock.props.items as Array<{
      title: string;
      icon: string;
    }>;
    expect(defaultItems.map((i) => i.title)).toEqual([
      'Python',
      'Java',
      'C',
      'HTML',
      'CSS',
      'JavaScript',
      'Linux',
      'Power BI',
      'Cloud Computing',
    ]);

    // Add, edit, and delete individual skill cards while preserving Hero/Navbar
    const editedItems = [
      ...defaultItems.filter((i) => i.title !== 'C'),
      { title: 'Docker', icon: 'none', description: 'Containers' },
    ].map((i) => (i.title === 'Python' ? { ...i, title: 'Python 3', icon: 'code' } : i));

    useBuilderStore.getState().updateBlockProps(featuresBlock.id, {
      heading: 'Technical Skills',
      items: editedItems,
    });

    const heroBlock = initialDoc.pages[0]!.blocks.find((b) => b.type === 'hero')!;
    useBuilderStore.getState().updateBlockProps(heroBlock.id, {
      headline: 'Cloud & Data Engineer',
    });

    const snapshot = structuredClone(useBuilderStore.getState().document);
    useBuilderStore.getState().initDocument('proj_skills_test', 'Tech Portfolio', snapshot);

    const reloadedFeatures = useBuilderStore
      .getState()
      .document.pages[0]!.blocks.find((b) => b.type === 'features')!;
    const reloadedHero = useBuilderStore
      .getState()
      .document.pages[0]!.blocks.find((b) => b.type === 'hero')!;
    expect(reloadedHero.props.headline).toBe('Cloud & Data Engineer');
    expect(
      (reloadedFeatures.props.items as Array<{ title: string }>).map((i) => i.title),
    ).toContain('Docker');
    expect(
      (reloadedFeatures.props.items as Array<{ title: string }>).map((i) => i.title),
    ).not.toContain('C');

    const files = compileBuilderToFiles(snapshot);
    const stylesCss = files.find((f) => f.relativePath === 'styles.css')?.content ?? '';
    const indexHtml = files.find((f) => f.relativePath === 'index.html')?.content ?? '';

    expect(stylesCss).toContain('.cn-skills-grid');
    expect(stylesCss).toContain('.cn-skill-card');
    expect(stylesCss).toContain('#E5142B');
    expect(indexHtml).toContain('Technical Skills');
    expect(indexHtml).toContain('Python 3');
    expect(indexHtml).toContain('Cloud Computing');
    expect(indexHtml).toContain('Docker');
    expect(indexHtml).toContain('<svg ');
  });

  it('validates multi-category AI project blueprints and blocks privilege escalation', () => {
    const portfolioBp = aiProjectBlueprintSchema.safeParse({
      title: 'Portfolio Website',
      summary: 'Editorial software engineer showcase with contact inquiry capture.',
      archetype: 'editorial_showcase',
      auth: { enabled: false, publicSignupRole: null, roles: [] },
      collections: [
        {
          name: 'inquiries',
          label: 'Inquiries',
          fields: [
            { name: 'senderName', type: 'string', required: true },
            { name: 'email', type: 'email', required: true },
            { name: 'message', type: 'text', required: true },
          ],
          readPolicy: 'authenticated',
          createRoles: ['public'],
        },
      ],
      pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: [] }],
      theme: { mode: 'dark' },
      features: ['Project showcase', 'Contact form'],
    });
    expect(portfolioBp.success).toBe(true);

    const ecommerceBp = aiProjectBlueprintSchema.safeParse({
      title: 'Modern E-Commerce Store',
      summary: 'Online catalog, cart, and customer order tracking.',
      archetype: 'storefront_checkout',
      auth: {
        enabled: true,
        publicSignupRole: 'customer',
        roles: [
          { name: 'customer', label: 'Customer', isPrivileged: false },
          { name: 'admin', label: 'Store Admin', isPrivileged: true },
        ],
      },
      collections: [
        {
          name: 'products',
          label: 'Products',
          fields: [
            { name: 'title', type: 'string', required: true },
            { name: 'price', type: 'number', required: true },
          ],
          readPolicy: 'public',
          createRoles: ['admin'],
          updateRoles: ['admin'],
          deleteRoles: ['admin'],
        },
        {
          name: 'orders',
          label: 'Orders',
          fields: [
            { name: 'total', type: 'number', required: true },
            { name: 'status', type: 'enum', enumValues: ['pending', 'paid', 'shipped'] },
          ],
          readPolicy: 'ownerOnly',
          readRoles: ['admin'],
          createRoles: ['customer'],
          updateRoles: ['admin'],
        },
      ],
      pages: [
        { id: 'shop', title: 'Shop', path: '/', primaryCollections: ['products'] },
        { id: 'orders', title: 'My Orders', path: '/orders', primaryCollections: ['orders'] },
      ],
      theme: { mode: 'light' },
      features: ['Catalog filters', 'Cart & checkout'],
    });
    expect(ecommerceBp.success).toBe(true);

    const hospitalBp = aiProjectBlueprintSchema.safeParse({
      title: 'Hospital Management System',
      summary: 'Multi-role clinical management for patients, doctors, and reception admins.',
      archetype: 'management_workspace',
      auth: {
        enabled: true,
        publicSignupRole: 'patient',
        roles: [
          { name: 'patient', label: 'Patient', isPrivileged: false },
          { name: 'doctor', label: 'Doctor', isPrivileged: true },
          { name: 'admin', label: 'Hospital Admin', isPrivileged: true },
        ],
      },
      collections: [
        {
          name: 'patients',
          label: 'Patients',
          fields: [
            { name: 'fullName', type: 'string', required: true },
            { name: 'diagnosis', type: 'text', required: false },
          ],
          readPolicy: 'roles',
          readRoles: ['doctor', 'admin'],
          createRoles: ['doctor', 'admin'],
          updateRoles: ['doctor', 'admin'],
          deleteRoles: ['admin'],
        },
        {
          name: 'appointments',
          label: 'Appointments',
          fields: [{ name: 'reason', type: 'string', required: true }],
          readPolicy: 'ownerOnly',
          readRoles: ['doctor', 'admin'],
          createRoles: ['patient', 'admin'],
          allowOwnerUpdate: true,
        },
      ],
      pages: [{ id: 'dash', title: 'Workspace', path: '/', primaryCollections: ['appointments'] }],
      theme: { mode: 'dark' },
      features: ['Role-based access', 'Appointments & triage'],
    });
    expect(hospitalBp.success).toBe(true);

    // Reject privilege escalation: publicSignupRole cannot be admin/doctor/privileged
    const adminSignupAttempt = aiProjectBlueprintSchema.safeParse({
      title: 'Unsafe Store',
      summary: 'Attempt to allow public admin signup.',
      archetype: 'storefront_checkout',
      auth: {
        enabled: true,
        publicSignupRole: 'admin',
        roles: [{ name: 'admin', label: 'Admin', isPrivileged: true }],
      },
      collections: [],
      pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: [] }],
      theme: { mode: 'dark' },
      features: ['Shop'],
    });
    expect(adminSignupAttempt.success).toBe(false);

    // Reject reserved metadata field overwrite or public update/delete
    const reservedFieldAttempt = aiProjectBlueprintSchema.safeParse({
      title: 'Bad Schema',
      summary: 'Declares reserved ownerId field.',
      archetype: 'custom_app',
      auth: { enabled: false, publicSignupRole: null, roles: [] },
      collections: [
        {
          name: 'tasks',
          label: 'Tasks',
          fields: [{ name: 'ownerId', type: 'string', required: true }],
          readPolicy: 'public',
          updateRoles: ['public'],
        },
      ],
      pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: ['tasks'] }],
      theme: { mode: 'dark' },
      features: ['Tasks'],
    });
    expect(reservedFieldAttempt.success).toBe(false);
  });

  it('maintains backward compatibility for legacy projects and verifies effective app_runtime Firestore rules', () => {
    const legacyNow = new Date().toISOString();
    const legacyParsed = projectDocSchema.parse({
      id: 'proj_legacy_1',
      ownerId: 'uid_owner_1',
      name: 'Legacy Static Site',
      slug: 'legacy-site',
      description: '',
      sourceType: 'template',
      framework: 'static',
      templateId: 'nebula-saas',
      githubRepo: null,
      builderState: null,
      activeDeploymentId: null,
      latestDeploymentId: null,
      status: 'draft',
      liveUrl: '/s/legacy-site',
      thumbnailUrl: null,
      totalBytes: 0,
      createdAt: legacyNow,
      updatedAt: legacyNow,
      publishedAt: null,
    });
    expect(legacyParsed.aiBlueprint).toBeNull();
    expect(legacyParsed.deletingStartedAt).toBeNull();

    const aiCreateParsed = createProjectInputSchema.safeParse({
      name: 'Hospital App',
      slug: 'hospital-app',
      sourceType: 'ai',
    });
    expect(aiCreateParsed.success).toBe(true);

    const firestoreRules = readFileSync(resolvePath(process.cwd(), 'firestore.rules'), 'utf8');
    // Verify no broad root wildcard rule grants read/write over app_runtime, and app_runtime denies all client access
    expect(firestoreRules).not.toMatch(/match\s+\/\{document=\*\*\}/);
    expect(firestoreRules).not.toMatch(/allow\s+read,\s*write:\s*if\s+true/);
    const wildcardMatches = firestoreRules.match(/match\s+\/\{[a-zA-Z0-9_]+=\*\*\}/g) ?? [];
    expect(wildcardMatches).toEqual(['match /{allPaths=**}']);
    expect(firestoreRules).toMatch(
      /match \/app_runtime\/\{projectId\}\s*\{\s*allow read, write: if false;\s*match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/,
    );
  });

  it('safely executes project deletion, preserves deleting state on runtime cleanup failure, and retries idempotently', async () => {
    const store = new Map<string, Record<string, unknown>>();
    store.set('projects/proj_1', {
      id: 'proj_1',
      ownerId: 'uid_1',
      slug: 'hospital-a',
      status: 'live',
      activeDeploymentId: 'dep_1',
      totalBytes: 2048,
    });
    store.set('projects/proj_2', {
      id: 'proj_2',
      ownerId: 'uid_1',
      slug: 'portfolio-b',
      status: 'live',
      activeDeploymentId: 'dep_2',
      totalBytes: 1024,
    });
    store.set('slugs/hospital-a', { projectId: 'proj_1', ownerId: 'uid_1' });
    store.set('users/uid_1', { uid: 'uid_1', storageUsed: 3072 });
    store.set('domains/hospital-a.cloudnest.app', { projectId: 'proj_1', ownerId: 'uid_1' });
    store.set('deployments/dep_1', { projectId: 'proj_1', ownerId: 'uid_1' });
    store.set('projects/proj_1/files/f1', { projectId: 'proj_1', ownerId: 'uid_1' });
    store.set('projects/proj_1/env/e1', { key: 'API_KEY' });
    store.set('analytics/a1', { projectId: 'proj_1', ownerId: 'uid_1' });
    store.set('app_runtime/proj_1/users/u1', { email: 'patient@example.com', role: 'patient' });
    store.set('app_runtime/proj_1/collections/patients/records/r1', { fullName: 'Jane Doe' });

    const makeDocRef = (path: string): CleanupDocRef => {
      const id = path.split('/').pop() ?? path;
      const ref: CleanupDocRef = {
        id,
        path,
        get: async (): Promise<CleanupDocSnapshot> => ({
          id,
          exists: store.has(path),
          ref,
          data: () => store.get(path),
        }),
        set: async (data, opts) => {
          const prev = opts?.merge ? (store.get(path) ?? {}) : {};
          store.set(path, { ...prev, ...data });
        },
        delete: async () => {
          store.delete(path);
        },
        collection: (sub: string) => makeCollectionRef(`${path}/${sub}`),
        listCollections: async () => {
          const childNames = new Set<string>();
          const prefix = `${path}/`;
          for (const key of store.keys()) {
            if (key.startsWith(prefix)) {
              const nextSeg = key.slice(prefix.length).split('/')[0];
              if (nextSeg) childNames.add(nextSeg);
            }
          }
          return Array.from(childNames).map((name) => makeCollectionRef(`${path}/${name}`));
        },
      };
      return ref;
    };

    const makeCollectionRef = (colPath: string): CleanupCollectionRef => {
      const readAll = async (): Promise<CleanupQuerySnapshot> => {
        const prefix = `${colPath}/`;
        const docs: CleanupDocSnapshot[] = [];
        for (const [key, val] of store.entries()) {
          if (key.startsWith(prefix) && !key.slice(prefix.length).includes('/')) {
            const ref = makeDocRef(key);
            docs.push({ id: ref.id, exists: true, ref, data: () => val });
          }
        }
        return { size: docs.length, docs };
      };
      return {
        doc: (id: string) => makeDocRef(`${colPath}/${id}`),
        where: (field: string, op: '==' | '!=', value: unknown) => ({
          get: async () => {
            const all = await readAll();
            const filtered = all.docs.filter((d) =>
              op === '==' ? d.data()?.[field] === value : d.data()?.[field] !== value,
            );
            return { size: filtered.length, docs: filtered };
          },
        }),
        get: readAll,
        listDocuments: async () => {
          const prefix = `${colPath}/`;
          const docIds = new Set<string>();
          for (const key of store.keys()) {
            if (key.startsWith(prefix)) {
              const id = key.slice(prefix.length).split('/')[0];
              if (id) docIds.add(id);
            }
          }
          return Array.from(docIds).map((id) => makeDocRef(`${colPath}/${id}`));
        },
      };
    };

    let shouldFailRuntime = true;
    const deletedStoragePrefixes: string[] = [];

    const mockDb: CleanupDb = {
      collection: (name: string) => makeCollectionRef(name),
      batch: () => {
        const ops: Array<() => Promise<unknown>> = [];
        return {
          set: (ref, data, opts) => {
            ops.push(() => ref.set(data, opts));
          },
          delete: (ref) => {
            ops.push(() => ref.delete());
          },
          commit: async () => {
            for (const op of ops) {
              await op();
            }
          },
        };
      },
      recursiveDelete: async (ref) => {
        if (shouldFailRuntime) {
          throw new Error('Simulated Firestore recursiveDelete timeout');
        }
        const rootPath = ref.path ?? `app_runtime/${ref.id}`;
        for (const key of Array.from(store.keys())) {
          if (key === rootPath || key.startsWith(`${rootPath}/`)) {
            store.delete(key);
          }
        }
      },
    };

    // Attempt 1: recursive runtime cleanup fails -> project marked deleting, slug removed, project kept for retry
    await expect(
      executeSafeProjectDeletion({
        db: mockDb,
        bucket: {
          deleteFiles: async ({ prefix }) => {
            deletedStoragePrefixes.push(prefix);
          },
        },
        projectId: 'proj_1',
        uid: 'uid_1',
        slug: 'hospital-a',
      }),
    ).rejects.toThrow(/Simulated Firestore recursiveDelete timeout/);

    expect(store.has('slugs/hospital-a')).toBe(false);
    expect(store.has('projects/proj_1')).toBe(true);
    expect(store.get('projects/proj_1')?.status).toBe('deleting');
    expect(store.get('projects/proj_1')?.activeDeploymentId).toBeNull();
    expect(typeof store.get('projects/proj_1')?.deletingStartedAt).toBe('string');
    expect(deletedStoragePrefixes).toEqual([]);

    // Attempt 2: transient fault clears -> retry finishes idempotently
    shouldFailRuntime = false;
    await executeSafeProjectDeletion({
      db: mockDb,
      bucket: {
        deleteFiles: async ({ prefix }) => {
          deletedStoragePrefixes.push(prefix);
        },
      },
      projectId: 'proj_1',
      uid: 'uid_1',
      slug: 'hospital-a',
      alreadyDeletingStartedAt: String(store.get('projects/proj_1')?.deletingStartedAt),
    });

    expect(store.has('projects/proj_1')).toBe(false);
    expect(store.has('app_runtime/proj_1/users/u1')).toBe(false);
    expect(store.has('app_runtime/proj_1/collections/patients/records/r1')).toBe(false);
    expect(store.has('domains/hospital-a.cloudnest.app')).toBe(false);
    expect(store.has('deployments/dep_1')).toBe(false);
    expect(store.has('projects/proj_1/files/f1')).toBe(false);
    expect(store.has('projects/proj_1/env/e1')).toBe(false);
    expect(store.has('analytics/a1')).toBe(false);
    expect(deletedStoragePrefixes).toEqual(['users/uid_1/projects/proj_1/', 'sites/hospital-a/']);
    expect(store.get('users/uid_1')?.storageUsed).toBe(1024);

    // Recursive fallback traversal (no recursiveDelete) is also idempotent on empty runtime
    const dbWithoutRecursive: CleanupDb = {
      collection: mockDb.collection,
      batch: mockDb.batch,
    };
    store.set('app_runtime/proj_empty/collections/items/records/i1', { name: 'Stale' });
    await deleteProjectRuntimeData(dbWithoutRecursive, 'proj_empty');
    expect(store.has('app_runtime/proj_empty/collections/items/records/i1')).toBe(false);
    await expect(
      deleteProjectRuntimeData(dbWithoutRecursive, 'proj_empty'),
    ).resolves.toBeUndefined();
  });

  it('strictly validates seedRecords against declared fields and rejects invalid or Firestore-unsafe values', () => {
    const buildCollectionBp = (seedRecords: Array<Record<string, unknown>>) =>
      aiProjectBlueprintSchema.safeParse({
        title: 'Storefront Test',
        summary: 'Product catalog with typed seed validation.',
        archetype: 'storefront_checkout',
        auth: {
          enabled: true,
          publicSignupRole: 'customer',
          roles: [
            { name: 'customer', label: 'Customer', isPrivileged: false },
            { name: 'admin', label: 'Admin', isPrivileged: true },
          ],
        },
        collections: [
          {
            name: 'products',
            label: 'Products',
            fields: [
              { name: 'title', type: 'string', required: true, maxLength: 20 },
              { name: 'price', type: 'number', required: true },
              { name: 'inStock', type: 'boolean', required: true },
              { name: 'tier', type: 'enum', enumValues: ['standard', 'pro'], required: true },
              { name: 'supportEmail', type: 'email', required: false },
              { name: 'docsUrl', type: 'url', required: false },
              { name: 'releaseDate', type: 'date', required: false },
            ],
            readPolicy: 'public',
            createRoles: ['admin'],
            seedRecords,
          },
        ],
        pages: [{ id: 'home', title: 'Shop', path: '/', primaryCollections: ['products'] }],
        theme: { mode: 'dark' },
        features: ['Catalog'],
      });

    expect(
      buildCollectionBp([
        {
          title: 'Cloud Router',
          price: 49.99,
          inStock: true,
          tier: 'pro',
          supportEmail: 'help@example.com',
          docsUrl: 'https://example.com/docs',
          releaseDate: '2026-12-01',
        },
      ]).success,
    ).toBe(true);

    // Reject undeclared field
    expect(
      buildCollectionBp([
        { title: 'Cloud Router', price: 49, inStock: true, tier: 'pro', extraSecret: 'bad' },
      ]).success,
    ).toBe(false);

    // Reject reserved fields
    for (const reserved of ['id', 'ownerId', 'createdAt', 'updatedAt']) {
      expect(
        buildCollectionBp([
          { title: 'Cloud Router', price: 49, inStock: true, tier: 'pro', [reserved]: 'hacked' },
        ]).success,
      ).toBe(false);
    }

    // Reject missing required field
    expect(buildCollectionBp([{ title: 'Cloud Router', price: 49, inStock: true }]).success).toBe(
      false,
    );

    // Reject wrong types, NaN, Infinity, undefined, null, nested objects, arrays, maxLength, bad enum
    expect(
      buildCollectionBp([{ title: 'Cloud Router', price: '49', inStock: true, tier: 'pro' }])
        .success,
    ).toBe(false);
    expect(
      buildCollectionBp([{ title: 'Cloud Router', price: Number.NaN, inStock: true, tier: 'pro' }])
        .success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        { title: 'Cloud Router', price: Number.POSITIVE_INFINITY, inStock: true, tier: 'pro' },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        {
          title: 'Cloud Router',
          price: 49,
          inStock: true,
          tier: 'pro',
          supportEmail: undefined,
        },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        {
          title: 'Cloud Router',
          price: 49,
          inStock: true,
          tier: 'pro',
          supportEmail: null,
        },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        {
          title: 'Cloud Router',
          price: 49,
          inStock: true,
          tier: 'pro',
          supportEmail: { nested: 'obj' },
        },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        {
          title: 'Cloud Router',
          price: 49,
          inStock: true,
          tier: 'pro',
          supportEmail: ['arr'],
        },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([
        {
          title: 'This Title Definitely Exceeds Twenty Chars',
          price: 49,
          inStock: true,
          tier: 'pro',
        },
      ]).success,
    ).toBe(false);
    expect(
      buildCollectionBp([{ title: 'Cloud Router', price: 49, inStock: true, tier: 'enterprise' }])
        .success,
    ).toBe(false);
  });

  it('enforces safe publicSignupRole allowlist against custom privileged role names while keeping protected roles valid', () => {
    expect(SAFE_PUBLIC_SIGNUP_ROLES.has('customer')).toBe(true);
    expect(SAFE_PUBLIC_SIGNUP_ROLES.has('patient')).toBe(true);
    expect(SAFE_PUBLIC_SIGNUP_ROLES.has('student')).toBe(true);

    // Custom privileged-looking names fail even if flagged isPrivileged: false
    for (const customRole of ['principal', 'billing_officer', 'dean', 'ceo', 'super_moderator']) {
      const attempt = aiProjectBlueprintSchema.safeParse({
        title: 'College Portal',
        summary: 'Portal testing custom role escalation block.',
        archetype: 'management_workspace',
        auth: {
          enabled: true,
          publicSignupRole: customRole,
          roles: [{ name: customRole, label: customRole, isPrivileged: false }],
        },
        collections: [],
        pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: [] }],
        theme: { mode: 'dark' },
        features: ['Portal'],
      });
      expect(attempt.success).toBe(false);
    }

    // Legitimate protected roles remain valid when paired with a safe publicSignupRole
    const validProtected = aiProjectBlueprintSchema.safeParse({
      title: 'College Portal',
      summary: 'Allows student public signup while keeping principal and faculty protected.',
      archetype: 'lms_classroom',
      auth: {
        enabled: true,
        publicSignupRole: 'student',
        roles: [
          { name: 'student', label: 'Student', isPrivileged: false },
          { name: 'faculty', label: 'Faculty', isPrivileged: true },
          { name: 'principal', label: 'Principal', isPrivileged: true },
        ],
      },
      collections: [
        {
          name: 'notices',
          label: 'Notices',
          fields: [{ name: 'title', type: 'string', required: true }],
          readPolicy: 'authenticated',
          createRoles: ['faculty', 'principal'],
          updateRoles: ['principal'],
          deleteRoles: ['principal'],
        },
      ],
      pages: [{ id: 'home', title: 'Portal', path: '/', primaryCollections: ['notices'] }],
      theme: { mode: 'dark' },
      features: ['Student login', 'Protected principal controls'],
    });
    expect(validProtected.success).toBe(true);
  });

  it('rejects protocol-relative URLs while allowing http(s) and root-relative paths in seedRecords', () => {
    const buildUrlSeedBp = (websiteUrl: string) =>
      aiProjectBlueprintSchema.safeParse({
        title: 'Storefront Directory',
        summary: 'Validates URL seed fields safely.',
        archetype: 'storefront_checkout',
        auth: {
          enabled: false,
          roles: [{ name: 'customer', label: 'Customer', isPrivileged: false }],
        },
        collections: [
          {
            name: 'vendors',
            label: 'Vendors',
            fields: [{ name: 'websiteUrl', type: 'url', required: true }],
            readPolicy: 'public',
            seedRecords: [{ websiteUrl }],
          },
        ],
        pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: ['vendors'] }],
        theme: { mode: 'light' },
        features: ['Vendor directory'],
      });

    for (const allowed of [
      'https://cdn.example.com/logo.png',
      'http://localhost:3000/img.png',
      '/assets/logo.png',
      '/shop',
      '/',
    ]) {
      expect(buildUrlSeedBp(allowed).success).toBe(true);
    }

    for (const blocked of [
      '//evil.example.com',
      '//cdn.evil.test/payload.js',
      '///evil.com',
      ' //evil.example.com',
      'javascript:alert(1)',
    ]) {
      expect(buildUrlSeedBp(blocked).success).toBe(false);
    }
  });

  it('normalizes whitespace and case for publicSignupRole checks', () => {
    const buildSignupBp = (publicSignupRole: string, normalizedRoleName: string) =>
      aiProjectBlueprintSchema.safeParse({
        title: 'Clinic App',
        summary: 'Tests publicSignupRole normalization and privilege enforcement.',
        archetype: 'management_workspace',
        auth: {
          enabled: true,
          publicSignupRole,
          roles: [{ name: normalizedRoleName, label: normalizedRoleName, isPrivileged: false }],
        },
        collections: [],
        pages: [{ id: 'home', title: 'Home', path: '/', primaryCollections: [] }],
        theme: { mode: 'dark' },
        features: ['Portal'],
      });

    expect(buildSignupBp(' ADMIN ', 'admin').success).toBe(false);
    expect(buildSignupBp('  Principal  ', 'principal').success).toBe(false);
    expect(buildSignupBp('Billing_Officer', 'billing_officer').success).toBe(false);

    for (const [rawRole, expected] of [
      [' Patient ', 'patient'],
      ['  Customer  ', 'customer'],
      ['  student ', 'student'],
    ] as const) {
      const parsed = buildSignupBp(rawRole, expected);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.auth.publicSignupRole).toBe(expected);
      }
    }
  });

  it('guards deleting projects with HTTP 409 Conflict while permitting non-deleting states', () => {
    class TestConflictError extends Error {
      readonly status: number;
      constructor(message: string, status: number) {
        super(message);
        this.status = status;
      }
    }

    expect(() =>
      assertProjectNotDeleting(
        'draft',
        'updated',
        (msg, status) => new TestConflictError(msg, status),
      ),
    ).not.toThrow();
    expect(() =>
      assertProjectNotDeleting(
        'live',
        'deployed',
        (msg, status) => new TestConflictError(msg, status),
      ),
    ).not.toThrow();

    for (const action of ['updated', 'duplicated', 'deployed']) {
      try {
        assertProjectNotDeleting(
          'deleting',
          action,
          (msg, status) => new TestConflictError(msg, status),
        );
        throw new Error('Expected assertProjectNotDeleting to throw 409');
      } catch (err) {
        expect(err).toBeInstanceOf(TestConflictError);
        expect((err as TestConflictError).status).toBe(409);
      }
    }
  });
});
