import { NextResponse } from 'next/server';
import { injectLiveHtmlBaseHref } from '@/lib/deploy/live-html';
import { normalizeRelativeFilePath } from '@/lib/files/validation';
import { readProjectFileByRelativePath } from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { buildSiteSecurityHeaders } from '@/lib/security/headers';

export const dynamic = 'force-dynamic';

/** Serves project files inline for the live preview iframe so relative CSS/JS/images resolve cleanly. */
export async function GET(request: Request, context: { params: { id: string; path?: string[] } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  const rawPath = context.params.path?.length ? context.params.path.join('/') : 'index.html';
  const normalized = normalizeRelativeFilePath(rawPath);
  if (!normalized) {
    return new NextResponse('Invalid path', { status: 400 });
  }

  try {
    const { file, buffer } = await readProjectFileByRelativePath(
      context.params.id,
      user.uid,
      normalized,
    );

    const isHtml = file.contentType.toLowerCase().startsWith('text/html');
    let bodyBytes: Buffer = buffer;
    if (isHtml) {
      const lastSlash = normalized.lastIndexOf('/');
      const assetDir = lastSlash === -1 ? '' : normalized.slice(0, lastSlash + 1);
      const previewBase = `/api/projects/${encodeURIComponent(context.params.id)}/files/preview/${assetDir}`;
      const requestPathname = new URL(request.url).pathname;
      bodyBytes = Buffer.from(
        injectLiveHtmlBaseHref(buffer.toString('utf-8'), previewBase, requestPathname),
        'utf-8',
      );
    }

    return new NextResponse(new Uint8Array(bodyBytes), {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'no-store',
        ...(isHtml
          ? buildSiteSecurityHeaders({ isPreviewIframe: true })
          : { 'X-Content-Type-Options': 'nosniff' }),
      },
    });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError && err.status === 404) {
      if (normalized === 'index.html') {
        const emptyHtml = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>CloudNest Preview</title></head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B0B0E;color:#FFFFFF;font-family:Inter,system-ui,sans-serif;text-align:center;padding:24px;">
    <div>
      <h2 style="margin:0 0 8px;color:#FFFFFF;">No index.html found</h2>
      <p style="margin:0;font-size:14px;color:#888888;">Upload or create an <code style="color:#E5142B;">index.html</code> file to see your live preview here.</p>
    </div>
  </body>
</html>`;
        return new NextResponse(emptyHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      return new NextResponse('Not found', { status: 404 });
    }
    return new NextResponse('Preview unavailable', { status: 500 });
  }
}
