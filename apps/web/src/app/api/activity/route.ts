import { NextResponse } from 'next/server';
import { listUserActivity } from '@/lib/firebase/activity';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const logs = await listUserActivity(user.uid, 40);
  return NextResponse.json({ logs }, { headers: { 'Cache-Control': 'no-store' } });
}
