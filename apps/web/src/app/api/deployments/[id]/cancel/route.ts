import { NextResponse } from 'next/server';
import { BuildJobError } from '@/lib/jobs/build-queue';
import { cancelDeploymentForOwner } from '@/lib/firebase/deployments';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const deployment = await cancelDeploymentForOwner(context.params.id, user.uid);
    return NextResponse.json({ deployment });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError || err instanceof BuildJobError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to cancel deployment.' }, { status: 500 });
  }
}
