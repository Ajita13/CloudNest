import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deployProject } from '@/lib/firebase/deployments';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const deployInputSchema = z.object({
  projectId: z.string().trim().min(1, 'projectId is required'),
  commitMessage: z.string().trim().max(160).optional(),
  async: z.boolean().optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = deployInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid deploy payload.' },
        { status: 400 },
      );
    }

    const deployment = await deployProject(user, parsed.data);
    return NextResponse.json({ deployment }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Deployment request failed.' }, { status: 500 });
  }
}
