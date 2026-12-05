import { NextResponse } from 'next/server';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { cloneTemplateIntoProject } from '@/lib/firebase/templates';
import { cloneTemplateInputSchema } from '@/lib/schemas/templates';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = cloneTemplateInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid clone payload.' },
        { status: 400 },
      );
    }

    const project = await cloneTemplateIntoProject(user, context.params.id, parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to clone template.' }, { status: 500 });
  }
}
