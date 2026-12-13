import { NextResponse, type NextRequest } from 'next/server';
import { verifyFirebaseTokenInEdge } from '@/lib/firebase/edge-verify';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import {
  extractHostname,
  extractSubdomainSlug as parseSubdomainSlug,
  isBlockedOnUserSiteOrigin,
  isDedicatedSitesOriginHost,
  normalizeOriginUrl,
} from '@/lib/security/origin-isolation';
import {
  buildRateLimitHeaders,
  checkRateLimit,
  getApiRateLimitConfig,
} from '@/lib/security/rate-limit';

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'cloudnest_session';
const ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'cloudnest.app').toLowerCase();

const customHostCache = new Map<string, { slug: string | null; expiresAt: number }>();

function getAppHostnames(): Set<string> {
  const set = new Set<string>(['localhost', '127.0.0.1', ROOT_DOMAIN, `www.${ROOT_DOMAIN}`]);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      set.add(new URL(appUrl).hostname.toLowerCase());
    } catch {
      // Ignore malformed env URL
    }
  }
  if (process.env.VERCEL_URL) {
    set.add(process.env.VERCEL_URL.toLowerCase().trim());
  }
  return set;
}

function isPlatformPreviewHost(hostname: string): boolean {
  return hostname.endsWith('.vercel.app') && !hostname.endsWith(`.${ROOT_DOMAIN}`);
}

/** Extracts a site slug from `<slug>.localhost` or `<slug>.<rootDomain>` if present. */
export function extractSubdomainSlug(hostHeader: string | null): string | null {
  return parseSubdomainSlug(hostHeader, ROOT_DOMAIN);
}

async function resolveCustomHostInEdge(request: NextRequest, host: string): Promise<string | null> {
  const cached = customHostCache.get(host);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.slug;
  }

  try {
    const internalBase = request.nextUrl.origin;
    const res = await fetch(
      `${internalBase}/api/domains/resolve?host=${encodeURIComponent(host)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { slug?: string | null };
    const slug = data.slug ?? null;
    customHostCache.set(host, { slug, expiresAt: Date.now() + 30_000 });
    return slug;
  } catch {
    return null;
  }
}

/**
 * 1) Rewrites wildcard subdomain requests (<slug>.localhost / <slug>.cloudnest.app)
 *    and verified custom hostnames (e.g. app.example.com) to /s/<slug>.
 * 2) Protects /dashboard/* routes and redirects authenticated users away from /login.
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHostHeader = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const firstHost = rawHostHeader?.split(',')[0] ?? null;
  const cleanHost = extractHostname(firstHost);
  const subdomainSlug = extractSubdomainSlug(firstHost);
  const sitesOrigin = normalizeOriginUrl(process.env.NEXT_PUBLIC_SITES_ORIGIN);
  const isDedicatedSitesHost = isDedicatedSitesOriginHost({
    hostHeader: firstHost,
    sitesOrigin,
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });

  // 0) Isolate user-site origins: block dashboard, auth, and private workspace APIs on dedicated site/subdomain/custom hosts
  const isUnknownCustomCandidate =
    Boolean(cleanHost) &&
    !isDedicatedSitesHost &&
    !subdomainSlug &&
    !getAppHostnames().has(cleanHost) &&
    !isPlatformPreviewHost(cleanHost) &&
    pathname !== '/api/domains/resolve';

  const resolvedCustomSlug = isUnknownCustomCandidate
    ? await resolveCustomHostInEdge(request, cleanHost)
    : null;

  const isUserSiteHost =
    isDedicatedSitesHost || Boolean(subdomainSlug) || Boolean(resolvedCustomSlug);
  if (isUserSiteHost && isBlockedOnUserSiteOrigin(pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Dashboard and workspace APIs are blocked on user-site origins.' },
        { status: 403 },
      );
    }
    return new NextResponse('Not Found', { status: 404 });
  }

  // On the dedicated sites origin root (`/`), avoid serving the CloudNest SaaS app/login
  if (isDedicatedSitesHost && pathname === '/') {
    const appTarget =
      normalizeOriginUrl(process.env.NEXT_PUBLIC_APP_URL) || 'https://cloudnest.app';
    return NextResponse.redirect(appTarget, 307);
  }

  // On the main dashboard origin, redirect direct `/s/<slug>` hits to the separate sites origin when configured
  if (!isDedicatedSitesHost && !subdomainSlug && sitesOrigin && pathname.startsWith('/s/')) {
    return NextResponse.redirect(new URL(`${pathname}${search}`, sitesOrigin), 307);
  }

  if (pathname.startsWith('/api/')) {
    // 1) Block untrusted site-preview contexts from querying private dashboard APIs
    const refererHeader = request.headers.get('referer');
    if (
      refererHeader &&
      pathname !== '/api/track' &&
      pathname !== '/api/forms/submit' &&
      !pathname.includes('/files/preview/')
    ) {
      try {
        const refPath = new URL(refererHeader).pathname;
        if (refPath.startsWith('/s/') || refPath.includes('/files/preview/')) {
          return NextResponse.json(
            { error: 'Site preview contexts cannot access workspace APIs.' },
            { status: 403 },
          );
        }
      } catch {
        // Ignore malformed optional referer on GET
      }
    }

    // 2) Enforce CSRF origin verification on state-changing API routes
    const csrfCheck = verifyCsrfOrigin({
      method: request.method,
      pathname,
      hostHeader: request.headers.get('x-forwarded-host') || request.headers.get('host'),
      originHeader: request.headers.get('origin'),
      refererHeader,
      secFetchSite: request.headers.get('sec-fetch-site'),
      appUrl: process.env.NEXT_PUBLIC_APP_URL,
      vercelUrl: process.env.VERCEL_URL,
    });
    if (!csrfCheck.ok) {
      return NextResponse.json({ error: csrfCheck.reason ?? 'Forbidden' }, { status: 403 });
    }

    // 3) Enforce per-IP sliding-window rate limits
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      '127.0.0.1';
    const rateGroup = pathname.split('/').slice(0, 4).join('/');
    const rateResult = checkRateLimit(`${clientIp}:${rateGroup}`, getApiRateLimitConfig(pathname));
    const rateHeaders = buildRateLimitHeaders(rateResult);

    if (!rateResult.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please slow down and try again shortly.' },
        { status: 429, headers: rateHeaders },
      );
    }

    const res = NextResponse.next();
    for (const [k, v] of Object.entries(rateHeaders)) {
      res.headers.set(k, v);
    }
    return res;
  }

  if (!pathname.startsWith('/_next/') && !pathname.startsWith('/s/')) {
    if (subdomainSlug) {
      const targetPath =
        pathname === '/' ? `/s/${subdomainSlug}` : `/s/${subdomainSlug}${pathname}`;
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-cloudnest-mount-root', '/');
      requestHeaders.set('x-cloudnest-public-pathname', pathname);
      return NextResponse.rewrite(new URL(`${targetPath}${search}`, request.url), {
        request: { headers: requestHeaders },
      });
    }

    if (resolvedCustomSlug) {
      const targetPath =
        pathname === '/' ? `/s/${resolvedCustomSlug}` : `/s/${resolvedCustomSlug}${pathname}`;
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-cloudnest-mount-root', '/');
      requestHeaders.set('x-cloudnest-public-pathname', pathname);
      return NextResponse.rewrite(new URL(`${targetPath}${search}`, request.url), {
        request: { headers: requestHeaders },
      });
    }
  }

  const isDashboardRoute = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isAuthRoute = pathname === '/login' || pathname === '/register';

  if (!isDashboardRoute && !isAuthRoute) {
    return NextResponse.next();
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const verifiedUser = sessionToken
    ? await verifyFirebaseTokenInEdge(sessionToken, projectId)
    : null;

  if (isDashboardRoute && !verifiedUser) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && verifiedUser) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
