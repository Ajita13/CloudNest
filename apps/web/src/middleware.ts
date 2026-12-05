import { NextResponse, type NextRequest } from 'next/server';
import { verifyFirebaseTokenInEdge } from '@/lib/firebase/edge-verify';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import {
  buildRateLimitHeaders,
  checkRateLimit,
  getApiRateLimitConfig,
} from '@/lib/security/rate-limit';

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'cloudnest_session';
const ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'cloudnest.app').toLowerCase();
const SYSTEM_SUBDOMAINS = new Set(['www', 'app', 'api', 'admin']);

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
  if (!hostHeader) return null;
  const host = hostHeader.split(':')[0]?.toLowerCase().trim();
  if (!host) return null;

  if (host.endsWith('.localhost')) {
    const sub = host.slice(0, -'.localhost'.length);
    if (sub && !sub.includes('.') && !SYSTEM_SUBDOMAINS.has(sub)) {
      return sub;
    }
    return null;
  }

  if (host.endsWith(`.${ROOT_DOMAIN}`)) {
    const sub = host.slice(0, -(ROOT_DOMAIN.length + 1));
    if (sub && !sub.includes('.') && !SYSTEM_SUBDOMAINS.has(sub)) {
      return sub;
    }
  }

  return null;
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

  if (pathname.startsWith('/api/')) {
    // 1) Block untrusted site-preview contexts from querying private dashboard APIs
    const refererHeader = request.headers.get('referer');
    if (refererHeader && pathname !== '/api/track' && !pathname.includes('/files/preview/')) {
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
    const rawHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const cleanHost = rawHost?.split(',')[0]?.split(':')[0]?.toLowerCase().trim() ?? '';
    const subdomainSlug = extractSubdomainSlug(rawHost?.split(',')[0] ?? null);

    if (subdomainSlug) {
      const targetPath =
        pathname === '/' ? `/s/${subdomainSlug}` : `/s/${subdomainSlug}${pathname}`;
      return NextResponse.rewrite(new URL(`${targetPath}${search}`, request.url));
    }

    if (cleanHost && !getAppHostnames().has(cleanHost) && !isPlatformPreviewHost(cleanHost)) {
      const customSlug = await resolveCustomHostInEdge(request, cleanHost);
      if (customSlug) {
        const targetPath = pathname === '/' ? `/s/${customSlug}` : `/s/${customSlug}${pathname}`;
        return NextResponse.rewrite(new URL(`${targetPath}${search}`, request.url));
      }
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
