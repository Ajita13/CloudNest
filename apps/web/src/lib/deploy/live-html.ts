/**
 * Helpers for ensuring static HTML served under /s/<slug>[[...path]] or preview URLs
 * resolves relative CSS, JS, image, and page links against the asset's true directory.
 */

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function getDirectoryPrefixFromPathname(pathname: string): string {
  if (!pathname) return '/';
  if (pathname.endsWith('/')) return pathname;
  const lastSlash = pathname.lastIndexOf('/');
  return lastSlash === -1 ? '/' : pathname.slice(0, lastSlash + 1);
}

export function computeLiveSiteBaseHref(params: {
  slug: string;
  resolvedPath: string;
  mountRoot?: string | null;
}): string {
  const mount = params.mountRoot === '/' ? '/' : `/s/${encodeURIComponent(params.slug)}/`;
  const normalizedAsset = params.resolvedPath.replace(/^\/+/, '');
  const lastSlash = normalizedAsset.lastIndexOf('/');
  const assetDir = lastSlash === -1 ? '' : normalizedAsset.slice(0, lastSlash + 1);
  return `${mount}${assetDir}`;
}

export function injectLiveHtmlBaseHref(
  html: string,
  baseHref: string,
  currentRequestPathname?: string | null,
): string {
  if (!baseHref || /<base\b/i.test(html)) {
    return html;
  }

  if (currentRequestPathname) {
    const browserDir = getDirectoryPrefixFromPathname(currentRequestPathname);
    if (browserDir === baseHref) {
      return html;
    }
  }

  const baseTag = `<base href="${escapeHtmlAttr(baseHref)}" />`;
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}${baseTag}`);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${baseTag}</head>`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (match) => `${match}<head>${baseTag}</head>`);
  }
  return `${baseTag}${html}`;
}

export function injectLiveSiteMeta(
  html: string,
  params: { slug: string; formEndpoint: string; formToken?: string },
): string {
  const tagsToInject: string[] = [];

  if (!/<meta\b[^>]*\bname=["']cloudnest-site-slug["'][^>]*>/i.test(html)) {
    tagsToInject.push(
      `<meta name="cloudnest-site-slug" content="${escapeHtmlAttr(params.slug)}" />`,
    );
  }
  if (!/<meta\b[^>]*\bname=["']cloudnest-form-endpoint["'][^>]*>/i.test(html)) {
    tagsToInject.push(
      `<meta name="cloudnest-form-endpoint" content="${escapeHtmlAttr(params.formEndpoint)}" />`,
    );
  }
  if (params.formToken && !/<meta\b[^>]*\bname=["']cloudnest-form-token["'][^>]*>/i.test(html)) {
    tagsToInject.push(
      `<meta name="cloudnest-form-token" content="${escapeHtmlAttr(params.formToken)}" />`,
    );
  }

  if (tagsToInject.length === 0) {
    return html;
  }

  const tags = tagsToInject.join('');
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${tags}</head>`);
  }
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}${tags}`);
  }
  return `${tags}${html}`;
}
