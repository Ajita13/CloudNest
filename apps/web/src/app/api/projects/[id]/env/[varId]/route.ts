import { NextResponse } from 'next/server';
import { deleteProjectEnvVar, revealProjectEnvVar } from '@/lib/firebase/env-vars';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { id: string; varId: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const revealed = await revealProjectEnvVar(context.params.id, user.uid, context.params.varId);
    return NextResponse.json(revealed);
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to reveal variable.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: { id: string; varId: string } },
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await deleteProjectEnvVar(context.params.id, user.uid, context.params.varId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to delete environment variable.' }, { status: 500 });
  }
}
