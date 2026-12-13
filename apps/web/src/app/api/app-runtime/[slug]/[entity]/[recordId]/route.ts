import { NextResponse } from 'next/server';
import {
  AppRuntimeError,
  deleteRuntimeEntityRecord,
  updateRuntimeEntityRecord,
} from '@/lib/firebase/app-runtime';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: { slug: string; entity: string; recordId: string } },
) {
  const user = await getAuthenticatedUser().catch(() => null);

  try {
    const body = await parseJsonBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Update payload must be a JSON object.' }, { status: 400 });
    }

    const result = await updateRuntimeEntityRecord({
      slug: context.params.slug,
      entity: context.params.entity,
      recordId: context.params.recordId,
      patch: body as Record<string, unknown>,
      actorUid: user?.uid ?? null,
    });
    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof AppRuntimeError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to update runtime record.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: { slug: string; entity: string; recordId: string } },
) {
  const user = await getAuthenticatedUser().catch(() => null);

  try {
    await deleteRuntimeEntityRecord({
      slug: context.params.slug,
      entity: context.params.entity,
      recordId: context.params.recordId,
      actorUid: user?.uid ?? null,
    });
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    if (err instanceof AppRuntimeError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to delete runtime record.' }, { status: 500 });
  }
}
