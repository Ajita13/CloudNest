import { NextResponse } from 'next/server';
import { z } from 'zod';
import { listProjectFiles, uploadProjectFiles } from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const createFileSchema = z.object({
  path: z.string().trim().min(1, 'File path is required'),
  content: z.string().default(''),
});

export async function GET(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const listing = await listProjectFiles(context.params.id, user);
    return NextResponse.json(listing);
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to list project files.' }, { status: 500 });
  }
}

export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = createFileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid file payload.' },
        { status: 400 },
      );
    }

    const result = await uploadProjectFiles(context.params.id, user, [
      {
        relativePath: parsed.data.path,
        buffer: Buffer.from(parsed.data.content, 'utf-8'),
      },
    ]);

    return NextResponse.json(
      {
        file: result.uploaded[0],
        storageUsed: result.storageUsed,
        storageLimit: result.storageLimit,
        projectTotalBytes: result.projectTotalBytes,
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to create file.' }, { status: 500 });
  }
}
