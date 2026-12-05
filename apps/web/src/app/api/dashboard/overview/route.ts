import { NextResponse } from 'next/server';
import { getDashboardOverview } from '@/lib/firebase/dashboard';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

/** Returns owner-scoped dashboard stats, recent projects, deployments, and 7-day usage series. */
export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const overview = await getDashboardOverview(user);
    return NextResponse.json({ overview });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load dashboard overview.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
