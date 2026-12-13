import { NextResponse } from 'next/server';
import { z } from 'zod';
import { pruneDeploymentRetention } from '@/lib/firebase/deployments';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const retentionInputSchema = z.object({
  projectId: z.string().trim().min(1, 'projectId is required'),
  keepCount: z.number().int().min(2).max(20).optional(),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = retentionInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid retention payload.' },
        { status: 400 },
      );
    }

    const result = await pruneDeploymentRetention(
      parsed.data.projectId,
      user.uid,
      parsed.data.keepCount ?? 5,
    );
    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to prune deployment retention.' }, { status: 500 });
  }
}
