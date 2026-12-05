import { NextResponse } from 'next/server';
import {
  createProjectForUser,
  listUserProjects,
  ProjectRepositoryError,
} from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { createProjectInputSchema } from '@/lib/schemas/projects';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const projects = await listUserProjects(user.uid);
    return NextResponse.json({ projects });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load projects.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = createProjectInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid project payload.' },
        { status: 400 },
      );
    }

    const project = await createProjectForUser(user, parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to create project.' }, { status: 500 });
  }
}
