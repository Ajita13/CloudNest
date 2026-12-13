import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addCustomDomainToProject, listUserDomains } from '@/lib/firebase/domains';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

const createDomainSchema = z.object({
  projectId: z.string().trim().min(1, 'projectId is required'),
  hostname: z.string().trim().min(3, 'Domain name is required'),
});

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId') ?? undefined;
    const domains = await listUserDomains(user.uid, projectId);
    return NextResponse.json({ domains });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load domains.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = createDomainSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid domain payload.' },
        { status: 400 },
      );
    }

    const domain = await addCustomDomainToProject(
      user,
      parsed.data.projectId,
      parsed.data.hostname,
    );
    return NextResponse.json({ domain }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to add custom domain.' }, { status: 500 });
  }
}
