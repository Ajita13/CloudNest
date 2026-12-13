import { NextResponse } from 'next/server';
import {
  deleteProjectForOwner,
  getProjectWorkspace,
  ProjectRepositoryError,
  updateProjectForOwner,
} from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { updateProjectInputSchema } from '@/lib/schemas/projects';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const workspace = await getProjectWorkspace(context.params.id, user.uid);
    return NextResponse.json(workspace);
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load project workspace.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = updateProjectInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' },
        { status: 400 },
      );
    }

    const project = await updateProjectForOwner(context.params.id, user.uid, parsed.data);
    return NextResponse.json({ project });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to update project.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await deleteProjectForOwner(context.params.id, user.uid);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to delete project.' }, { status: 500 });
  }
}
