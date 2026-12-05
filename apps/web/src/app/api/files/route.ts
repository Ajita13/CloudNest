import { NextResponse } from 'next/server';
import { listAllUserFiles } from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await listAllUserFiles(user);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load files.' }, { status: 500 });
  }
}
