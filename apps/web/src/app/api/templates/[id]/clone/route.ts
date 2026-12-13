import { NextResponse } from 'next/server';
import { deployProject } from '@/lib/firebase/deployments';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { cloneTemplateIntoProject } from '@/lib/firebase/templates';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { cloneTemplateInputSchema } from '@/lib/schemas/templates';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = cloneTemplateInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid clone payload.' },
        { status: 400 },
      );
    }

    const project = await cloneTemplateIntoProject(user, context.params.id, parsed.data);
    const deployment = parsed.data.deployImmediately
      ? await deployProject(user, {
          projectId: project.id,
          commitMessage: `One-click template deploy (${context.params.id})`,
        })
      : null;

    return NextResponse.json({ project, deployment }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to clone template.' }, { status: 500 });
  }
}
