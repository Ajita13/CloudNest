import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { trackPageView } from '@/lib/firebase/analytics';

export const runtime = 'nodejs';

const trackBodySchema = z.object({
  slug: z.string().trim().min(1).max(64),
  path: z.string().trim().max(240).optional(),
  referrer: z.string().trim().max(500).optional(),
  screenWidth: z.number().int().min(0).max(10000).optional(),
});

function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip') || '127.0.0.1';
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    if (!rawText) {
      return NextResponse.json({ error: 'Empty beacon payload.' }, { status: 400 });
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText) as unknown;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    const parsed = trackBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid tracking payload.' }, { status: 400 });
    }

    const recorded = await trackPageView({
      slug: parsed.data.slug,
      path: parsed.data.path,
      referrer: parsed.data.referrer,
      screenWidth: parsed.data.screenWidth,
      userAgent: request.headers.get('user-agent') || 'Unknown',
      ip: extractClientIp(request),
      headers: request.headers,
    });

    if (!recorded) {
      return NextResponse.json({ error: 'Unknown site slug.' }, { status: 404 });
    }

    return new NextResponse(null, {
      status: 204,
      headers: CORS_HEADERS,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to record page view.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
