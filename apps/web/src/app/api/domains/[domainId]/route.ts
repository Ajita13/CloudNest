import { NextResponse } from 'next/server';
import { deleteCustomDomain, setPrimaryProjectDomain } from '@/lib/firebase/domains';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function PATCH(_request: Request, context: { params: { domainId: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const domain = await setPrimaryProjectDomain(
      user.uid,
      decodeURIComponent(context.params.domainId),
    );
    return NextResponse.json({ domain });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to set primary domain.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: { domainId: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await deleteCustomDomain(user.uid, decodeURIComponent(context.params.domainId));
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to delete domain.' }, { status: 500 });
  }
}
