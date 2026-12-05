const RESERVED_SLUGS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'dashboard',
  'login',
  'auth',
  'static',
  'assets',
  'cdn',
  'docs',
  'support',
  'status',
  'cloudnest',
]);

/** Converts an arbitrary project title into a valid lowercase URL-safe slug. */
export function slugifyProjectName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  if (cleaned.length >= 3) {
    return cleaned.replace(/-+$/, '') || 'my-site';
  }
  return cleaned ? `${cleaned}-site`.slice(0, 48) : 'my-site';
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}
