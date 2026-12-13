import { NextResponse, type NextRequest } from 'next/server';
import { FormSubmissionError, submitPublicSiteForm } from '@/lib/firebase/forms';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

function extractClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip') || '127.0.0.1';
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const ip = extractClientIp(request);
    const rate = checkRateLimit(`form-submit:${ip}`, { limit: 15, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many form submissions. Please wait a minute and try again.' },
        { status: 429, headers: CORS_HEADERS },
      );
    }

    let body: unknown;
    try {
      body = (await request.json()) as unknown;
    } catch {
      return NextResponse.json(
        { error: 'Invalid form submission payload.' },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    const rawSlug =
      body && typeof body === 'object' && typeof (body as { slug?: unknown }).slug === 'string'
        ? (body as { slug: string }).slug.trim().toLowerCase()
        : '';
    if (rawSlug) {
      const siteRate = checkRateLimit(`form-site:${ip}:${rawSlug}`, {
        limit: 8,
        windowMs: 60_000,
      });
      if (!siteRate.allowed) {
        return NextResponse.json(
          {
            error:
              'Too many submissions for this site in one minute. Please wait shortly and try again.',
          },
          { status: 429, headers: CORS_HEADERS },
        );
      }
    }

    const receipt = await submitPublicSiteForm(body, { requireFormToken: true });
    return NextResponse.json(receipt, {
      status: 201,
      headers: CORS_HEADERS,
    });
  } catch (err: unknown) {
    if (err instanceof FormSubmissionError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: CORS_HEADERS },
      );
    }
    const message = err instanceof Error ? err.message : 'Unable to submit form right now.';
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}
