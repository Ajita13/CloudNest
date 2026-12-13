import { NextResponse } from 'next/server';
import {
  AppRuntimeError,
  createRuntimeEntityRecord,
  listRuntimeEntityRecords,
} from '@/lib/firebase/app-runtime';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { checkRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: { slug: string; entity: string } }) {
  const { searchParams } = new URL(request.url);
  const user = await getAuthenticatedUser().catch(() => null);
  const workspaceAdmin = request.headers.get('x-cn-workspace-role') === 'admin';

  try {
    const result = await listRuntimeEntityRecords({
      slug: context.params.slug,
      entity: context.params.entity,
      search: searchParams.get('q') ?? undefined,
      category: searchParams.get('category') ?? undefined,
      status: searchParams.get('status') ?? undefined,
      includeUnmaskedEmails: Boolean(user || workspaceAdmin),
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    if (err instanceof AppRuntimeError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to query runtime records.' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: { slug: string; entity: string } },
) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown';
  const rate = checkRateLimit(`runtime:post:${ip}:${context.params.slug}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many requests. Try again shortly.' }, { status: 429 });
  }

  const user = await getAuthenticatedUser().catch(() => null);

  try {
    const body = await parseJsonBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Payload must be a JSON object.' }, { status: 400 });
    }

    const result = await createRuntimeEntityRecord({
      slug: context.params.slug,
      entity: context.params.entity,
      payload: body as Record<string, unknown>,
      actorUid: user?.uid ?? null,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof AppRuntimeError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to save runtime record.' }, { status: 500 });
  }
}
