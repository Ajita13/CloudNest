const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface CsrfCheckInput {
  method: string;
  pathname: string;
  hostHeader: string | null;
  originHeader: string | null;
  refererHeader: string | null;
  secFetchSite?: string | null;
  appUrl?: string;
  vercelUrl?: string;
}

/**
 * Validates same-origin CSRF guarantees on state-changing API requests.
 * Exempts HMAC-verified webhooks and public cookie-free analytics beacons.
 */
export function verifyCsrfOrigin(input: CsrfCheckInput): { ok: boolean; reason?: string } {
  if (!STATE_CHANGING_METHODS.has(input.method.toUpperCase())) {
    return { ok: true };
  }

  if (
    input.pathname.startsWith('/api/webhooks/') ||
    input.pathname === '/api/track' ||
    input.pathname === '/api/forms/submit'
  ) {
    return { ok: true };
  }

  // Reject any request originating from a user-hosted site preview path
  if (input.refererHeader) {
    try {
      const refUrl = new URL(input.refererHeader);
      if (refUrl.pathname.startsWith('/s/') || refUrl.pathname.includes('/files/preview/')) {
        return { ok: false, reason: 'Blocked API mutation from site preview context.' };
      }
    } catch {
      return { ok: false, reason: 'Malformed Referer header.' };
    }
  }

  if (input.secFetchSite && input.secFetchSite.toLowerCase() === 'cross-site') {
    return { ok: false, reason: 'Cross-site state-changing request rejected.' };
  }

  const allowedHosts = new Set<string>(['localhost', '127.0.0.1']);
  if (input.hostHeader) {
    allowedHosts.add(input.hostHeader.toLowerCase().trim());
    const bareHost = input.hostHeader.split(':')[0]?.toLowerCase().trim();
    if (bareHost) allowedHosts.add(bareHost);
  }
  if (input.appUrl) {
    try {
      const parsedApp = new URL(input.appUrl);
      allowedHosts.add(parsedApp.host.toLowerCase());
      allowedHosts.add(parsedApp.hostname.toLowerCase());
    } catch {
      // Ignore invalid env URL
    }
  }

  if (input.vercelUrl) {
    allowedHosts.add(input.vercelUrl.toLowerCase().trim());
  }

  if (input.originHeader) {
    try {
      const originUrl = new URL(input.originHeader);
      const originHost = originUrl.host.toLowerCase();
      const originHostname = originUrl.hostname.toLowerCase();
      if (!allowedHosts.has(originHost) && !allowedHosts.has(originHostname)) {
        return { ok: false, reason: `Untrusted Origin: ${originHost}` };
      }
    } catch {
      return { ok: false, reason: 'Malformed Origin header.' };
    }
  }

  return { ok: true };
}
