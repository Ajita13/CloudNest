import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  deleteProjectFile,
  readProjectFile,
  renameOrMoveProjectFile,
  saveProjectFileContent,
} from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const patchFileSchema = z.union([
  z.object({ content: z.string() }),
  z.object({ nextPath: z.string().trim().min(1, 'Destination path is required') }),
]);

export async function GET(request: Request, context: { params: { id: string; fileId: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const isDownload = searchParams.get('download') === '1';
    const result = await readProjectFile(context.params.id, user.uid, context.params.fileId);

    if (isDownload) {
      const filename = result.file.path.split('/').pop() ?? 'download';
      return new NextResponse(new Uint8Array(result.buffer), {
        status: 200,
        headers: {
          'Content-Type': result.file.contentType,
          'Content-Disposition': `attachment; filename="${filename.replace(/"/g, '')}"`,
          'Content-Length': String(result.buffer.byteLength),
        },
      });
    }

    return NextResponse.json({
      file: result.file,
      textContent: result.textContent,
      dataUrl: result.dataUrl,
    });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to read file.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: { id: string; fileId: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = patchFileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid file update payload.' },
        { status: 400 },
      );
    }

    if ('content' in parsed.data) {
      const saved = await saveProjectFileContent(
        context.params.id,
        user,
        context.params.fileId,
        parsed.data.content,
      );
      return NextResponse.json(saved);
    }

    const moved = await renameOrMoveProjectFile(
      context.params.id,
      user.uid,
      context.params.fileId,
      parsed.data.nextPath,
    );
    return NextResponse.json({ file: moved });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to update file.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: { id: string; fileId: string } },
) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await deleteProjectFile(context.params.id, user, context.params.fileId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to delete file.' }, { status: 500 });
  }
}
