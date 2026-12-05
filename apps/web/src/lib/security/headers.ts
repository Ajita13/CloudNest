/** Returns hardened CSP and isolation headers for user-uploaded or deployed sites. */
export function buildSiteSecurityHeaders(
  options: { isPreviewIframe?: boolean } = {},
): Record<string, string> {
  const cspDirectives = options.isPreviewIframe
    ? [
        "default-src 'self' data: blob:",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https:",
        'img-src * data: blob:',
        'font-src * data:',
        "connect-src 'none'",
        "form-action 'none'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "base-uri 'self'",
      ]
    : [
        "default-src 'self' https: data: blob: 'unsafe-inline'",
        "script-src 'self' https: 'unsafe-inline'",
        "style-src 'self' https: 'unsafe-inline'",
        'img-src * data: blob:',
        'font-src * data:',
        "connect-src 'self' https:",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "base-uri 'self'",
      ];

  return {
    'Content-Security-Policy': cspDirectives.join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': options.isPreviewIframe ? 'same-origin' : 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'X-Frame-Options': 'SAMEORIGIN',
  };
}
