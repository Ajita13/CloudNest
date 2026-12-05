import { NextResponse } from 'next/server';
import { serveLiveSiteAsset } from '@/lib/firebase/deployments';
import { injectTrackingScript } from '@/lib/analytics/tracker-script';
import { buildSiteSecurityHeaders } from '@/lib/security/headers';

export const dynamic = 'force-dynamic';

function buildCustom404Html(slug: string, requestedPath: string): string {
  const safeSlug = slug.replace(/[<>&"']/g, '');
  const safePath = requestedPath.replace(/[<>&"']/g, '');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>404 — Site or Page Not Found | CloudNest</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: radial-gradient(circle at center, #24090D, #050506 72%); color: #FFFFFF; font-family: Inter, system-ui, sans-serif; }
      .card { max-width: 480px; width: 100%; padding: 36px; border-radius: 14px; border: 1px solid #2A2A30; background: #101014; text-align: center; box-shadow: 0 24px 60px -24px rgba(0,0,0,0.8); }
      .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: rgba(229,20,43,0.16); color: #E5142B; border: 1px solid rgba(229,20,43,0.35); margin-bottom: 14px; }
      h1 { margin: 0 0 10px; font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
      p { margin: 0 0 22px; font-size: 14px; color: #888888; line-height: 1.6; }
      code { color: #FFFFFF; }
      a { display: inline-block; padding: 10px 20px; border-radius: 10px; background: #E5142B; color: #fff; text-decoration: none; font-size: 13px; font-weight: 700; }
      a:hover { background: #C20F23; }
    </style>
  </head>
  <body>
    <main class="card">
      <span class="badge">404 • CloudNest Edge</span>
      <h1>Page not found</h1>
      <p>No active deployment asset was found for <code>/s/${safeSlug}${safePath ? `/${safePath}` : ''}</code>. If you own this project, deploy a version from your dashboard.</p>
      <a href="/">Return to CloudNest</a>
    </main>
  </body>
</html>`;
}

/** Serves the active deployed site version at /s/<slug>[[...path]] with MIME types & caching. */
export async function GET(
  _request: Request,
  context: { params: { slug: string; path?: string[] } },
) {
  const pathSegments = context.params.path ?? [];
  const asset = await serveLiveSiteAsset(context.params.slug, pathSegments);

  if (!asset) {
    return new NextResponse(buildCustom404Html(context.params.slug, pathSegments.join('/')), {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        ...buildSiteSecurityHeaders({ isPreviewIframe: false }),
      },
    });
  }

  const isHtmlAsset = asset.contentType.toLowerCase().startsWith('text/html');
  const appOrigin = process.env.NEXT_PUBLIC_SITES_ORIGIN
    ? process.env.NEXT_PUBLIC_APP_URL
    : undefined;
  const bodyBytes = isHtmlAsset
    ? Buffer.from(
        injectTrackingScript(asset.buffer.toString('utf-8'), context.params.slug, appOrigin),
        'utf-8',
      )
    : asset.buffer;

  const siteHeaders = isHtmlAsset
    ? buildSiteSecurityHeaders({ isPreviewIframe: false })
    : { 'X-Content-Type-Options': 'nosniff' };

  return new NextResponse(new Uint8Array(bodyBytes), {
    status: 200,
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': asset.cacheControl,
      'X-CloudNest-Version': `v${asset.version}`,
      ...siteHeaders,
    },
  });
}
