import { NextResponse } from 'next/server';
import { revokeApiKey } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

export async function DELETE(_request: Request, context: { params: { keyId: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await revokeApiKey(user.uid, context.params.keyId);
    return NextResponse.json({ revoked: true });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Unable to revoke API key.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
