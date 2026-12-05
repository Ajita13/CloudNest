import { NextResponse } from 'next/server';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { getDecryptedGitHubToken, listGitHubRepos } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const token = await getDecryptedGitHubToken(user.uid);
  if (!token) {
    return NextResponse.json({ error: 'GitHub account is not connected yet.' }, { status: 400 });
  }

  try {
    const repos = await listGitHubRepos(token);
    return NextResponse.json({ repos });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to list GitHub repositories.' }, { status: 500 });
  }
}
