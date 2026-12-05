import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

/** Returns the current authenticated user's Firestore profile or 401. */
export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ user });
}
