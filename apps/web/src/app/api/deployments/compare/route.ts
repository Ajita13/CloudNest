import { NextResponse } from 'next/server';
import { compareDeployments } from '@/lib/firebase/deployments';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser('read');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const left = searchParams.get('left')?.trim() ?? '';
  const right = searchParams.get('right')?.trim() ?? '';

  if (!left || !right) {
    return NextResponse.json(
      { error: 'Both "left" and "right" deployment query parameters are required.' },
      { status: 400 },
    );
  }

  try {
    const comparison = await compareDeployments(user.uid, left, right);
    return NextResponse.json({ comparison });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to compare deployments.' }, { status: 500 });
  }
}
