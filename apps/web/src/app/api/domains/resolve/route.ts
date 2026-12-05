import { NextResponse } from 'next/server';
import { resolveHostnameToSlug } from '@/lib/firebase/domains';

export const dynamic = 'force-dynamic';

/** Resolves a verified custom domain hostname to its CloudNest project slug for Edge Middleware. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const host = searchParams.get('host')?.trim();
  if (!host) {
    return NextResponse.json({ slug: null }, { status: 400 });
  }

  const slug = await resolveHostnameToSlug(host);
  return NextResponse.json(
    { slug },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    },
  );
}
