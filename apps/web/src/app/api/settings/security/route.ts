import { NextResponse } from 'next/server';
import { getSecurityOverview, revokeAllUserSessions } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const security = await getSecurityOverview(user.uid);
  return NextResponse.json({ security }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await revokeAllUserSessions(user.uid);
    const security = await getSecurityOverview(user.uid);
    return NextResponse.json({ revoked: true, security });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Failed to revoke sessions.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
