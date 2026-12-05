import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { listTemplates } from '@/lib/firebase/templates';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await listTemplates();
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: 'Failed to load templates.' }, { status: 500 });
  }
}
