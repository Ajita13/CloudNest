const SYSTEM_SUBDOMAINS = new Set(['www', 'app', 'api', 'admin']);

export function normalizeOriginUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return null;
  }
}

export function extractHostname(hostHeader: string | null | undefined): string {
  if (!hostHeader) return '';
  return hostHeader.split(',')[0]?.split(':')[0]?.toLowerCase().trim() ?? '';
}

/** Extracts a site slug from `<slug>.localhost` or `<slug>.<rootDomain>` if present. */
export function extractSubdomainSlug(
  hostHeader: string | null,
  rootDomain = 'cloudnest.app',
): string | null {
  const host = extractHostname(hostHeader);
  if (!host) return null;

  const normalizedRoot = rootDomain.toLowerCase();

  if (host.endsWith('.localhost')) {
    const sub = host.slice(0, -'.localhost'.length);
    if (sub && !sub.includes('.') && !SYSTEM_SUBDOMAINS.has(sub)) {
      return sub;
    }
    return null;
  }

  if (host.endsWith(`.${normalizedRoot}`)) {
    const sub = host.slice(0, -(normalizedRoot.length + 1));
    if (sub && !sub.includes('.') && !SYSTEM_SUBDOMAINS.has(sub)) {
      return sub;
    }
  }

  return null;
}

/**
 * Checks whether an incoming hostname is dedicated solely to serving user-uploaded sites
 * rather than the main CloudNest dashboard application.
 */
export function isDedicatedSitesOriginHost(params: {
  hostHeader: string | null;
  sitesOrigin?: string | null;
  appUrl?: string | null;
}): boolean {
  const incomingHost = extractHostname(params.hostHeader);
  const sitesOrigin = normalizeOriginUrl(params.sitesOrigin);
  if (!incomingHost || !sitesOrigin) return false;

  const sitesHost = new URL(sitesOrigin).hostname.toLowerCase();
  const appOrigin = normalizeOriginUrl(params.appUrl);
  const appHost = appOrigin ? new URL(appOrigin).hostname.toLowerCase() : '';

  if (appHost && sitesHost === appHost) {
    return false;
  }

  return incomingHost === sitesHost;
}

/** Returns true for dashboard, auth, and private workspace APIs that must never be exposed on user-site origins. */
export function isBlockedOnUserSiteOrigin(pathname: string): boolean {
  if (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/design-system'
  ) {
    return true;
  }

  if (pathname.startsWith('/api/')) {
    return (
      pathname !== '/api/track' && pathname !== '/api/health' && pathname !== '/api/forms/submit'
    );
  }

  return false;
}

/**
 * Resolves the public URL for a deployed site slug.
 * Uses `NEXT_PUBLIC_SITES_ORIGIN` when configured so user sites execute on a separate origin from the dashboard.
 */
export function buildPublicSiteUrl(
  slug: string,
  sitesOriginEnv: string | undefined = process.env.NEXT_PUBLIC_SITES_ORIGIN,
): string {
  const path = `/s/${slug}`;
  const origin = normalizeOriginUrl(sitesOriginEnv);
  return origin ? `${origin}${path}` : path;
}
