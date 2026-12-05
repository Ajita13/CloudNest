import { createHash } from 'node:crypto';

export type DeviceCategory = 'desktop' | 'mobile' | 'tablet';

/** Parses device type from User-Agent and optional viewport width without storing raw UA. */
export function detectDeviceCategory(userAgent: string, screenWidth?: number): DeviceCategory {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }
  if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)) {
    return 'mobile';
  }
  if (typeof screenWidth === 'number' && screenWidth > 0) {
    if (screenWidth < 640) return 'mobile';
    if (screenWidth < 1024) return 'tablet';
  }
  return 'desktop';
}

/** Extracts coarse browser family from User-Agent. */
export function detectBrowserName(userAgent: string): string {
  const ua = userAgent;
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Other';
}

/** Normalizes referrer URL into a clean domain or "Direct". */
export function normalizeReferrerHost(rawReferrer: string | undefined, siteSlug: string): string {
  if (!rawReferrer) return 'Direct';
  const trimmed = rawReferrer.trim();
  if (!trimmed) return 'Direct';

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host || host.includes(`${siteSlug}.`) || host === 'localhost' || host === '127.0.0.1') {
      return 'Direct';
    }
    return host.replace(/^www\./, '');
  } catch {
    return 'Direct';
  }
}

/** Normalizes tracked page path (stripping query strings & /s/<slug> prefix). */
export function normalizeTrackedPath(rawPath: string | undefined, slug: string): string {
  if (!rawPath) return '/';
  let cleaned = rawPath.split('?')[0]?.split('#')[0]?.trim() || '/';
  const localPrefix = `/s/${slug}`;
  if (cleaned.startsWith(localPrefix)) {
    cleaned = cleaned.slice(localPrefix.length) || '/';
  }
  if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`;
  return cleaned.slice(0, 120) || '/';
}

/** Extracts coarse country code from edge/proxy headers if available. */
export function extractCountryFromHeaders(headers: Headers): string {
  const raw =
    headers.get('cf-ipcountry') ||
    headers.get('x-vercel-ip-country') ||
    headers.get('x-appengine-country') ||
    headers.get('x-country-code');
  if (raw && /^[A-Za-z]{2}$/.test(raw.trim())) {
    return raw.trim().toUpperCase();
  }
  return 'Local / Unknown';
}

/** Computes a non-reversible daily salted visitor hash with zero cookies or stored IPs. */
export function computeDailyVisitorHash(ip: string, userAgent: string, dateKey: string): string {
  return createHash('sha256')
    .update(`${dateKey}|${ip}|${userAgent}|cloudnest-anon`)
    .digest('hex')
    .slice(0, 16);
}
