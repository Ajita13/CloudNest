import { NextResponse } from 'next/server';
import { getTemplatePreviewAsset } from '@/lib/firebase/templates';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { id: string; path?: string[] } }) {
  const rawPath = context.params.path?.length ? context.params.path.join('/') : 'index.html';
  const asset = await getTemplatePreviewAsset(context.params.id, rawPath);

  if (!asset) {
    return new NextResponse('Template asset not found', { status: 404 });
  }

  return new NextResponse(new Uint8Array(asset.buffer), {
    status: 200,
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
