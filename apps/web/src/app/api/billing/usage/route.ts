import { NextResponse } from 'next/server';
import { getBillingUsage } from '@/lib/firebase/account';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const usage = await getBillingUsage(user);
  return NextResponse.json(usage, { headers: { 'Cache-Control': 'no-store' } });
}
