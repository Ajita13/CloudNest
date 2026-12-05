import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { disconnectGitHubIntegration, getGitHubConnectionStatus } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const status = await getGitHubConnectionStatus(user.uid);
  return NextResponse.json(status);
}

export async function DELETE() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await disconnectGitHubIntegration(user.uid);
  return NextResponse.json({ ok: true });
}
