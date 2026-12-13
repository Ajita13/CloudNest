import { NextResponse } from 'next/server';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { getDecryptedGitHubToken, listGitHubBranches } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const owner = searchParams.get('owner')?.trim();
  const repo = searchParams.get('repo')?.trim();
  if (!owner || !repo) {
    return NextResponse.json(
      { error: 'owner and repo query params are required.' },
      { status: 400 },
    );
  }

  try {
    const token = await getDecryptedGitHubToken(user.uid);
    if (!token) {
      return NextResponse.json(
        {
          error: 'GitHub account not connected. Connect GitHub in Settings or import modal first.',
        },
        { status: 400 },
      );
    }
    const branches = await listGitHubBranches(token, owner, repo);
    return NextResponse.json({ branches });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to fetch repository branches.' }, { status: 500 });
  }
}
