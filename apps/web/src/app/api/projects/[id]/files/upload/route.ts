import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MAX_DIRECT_MULTIPART_BYTES } from '@/lib/files/validation';
import {
  ingestStagedProjectFile,
  uploadProjectFiles,
  type IncomingUploadItem,
} from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

const stagedIngestSchema = z.object({
  storageObjectPath: z.string().trim().min(1),
  fileName: z.string().trim().min(1),
});

export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as unknown;
      const parsed = stagedIngestSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid staged upload payload.' },
          { status: 400 },
        );
      }

      const result = await ingestStagedProjectFile(
        context.params.id,
        user,
        parsed.data.storageObjectPath,
        parsed.data.fileName,
      );
      return NextResponse.json(result, { status: 201 });
    }

    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (
        Number.isFinite(contentLength) &&
        contentLength > MAX_DIRECT_MULTIPART_BYTES + 128 * 1024
      ) {
        return NextResponse.json(
          {
            error:
              'Direct uploads above 4 MB must upload directly to Firebase Storage staging first.',
          },
          { status: 413 },
        );
      }
    }

    const formData = await request.formData();
    const fileEntries = formData.getAll('files');
    const pathEntries = formData.getAll('paths');

    if (fileEntries.length === 0) {
      return NextResponse.json({ error: 'No files attached for upload.' }, { status: 400 });
    }

    const items: IncomingUploadItem[] = [];
    let totalBytes = 0;
    for (let index = 0; index < fileEntries.length; index += 1) {
      const entry = fileEntries[index];
      if (!(entry instanceof File)) continue;

      const customPath = pathEntries[index];
      const relativePath =
        typeof customPath === 'string' && customPath.trim().length > 0
          ? customPath.trim()
          : entry.name;

      const arrayBuffer = await entry.arrayBuffer();
      totalBytes += arrayBuffer.byteLength;
      if (totalBytes > MAX_DIRECT_MULTIPART_BYTES) {
        return NextResponse.json(
          {
            error:
              'Direct multipart upload exceeds 4 MB. Use staged Firebase Storage upload for large files/ZIPs.',
          },
          { status: 413 },
        );
      }

      items.push({
        relativePath,
        buffer: Buffer.from(arrayBuffer),
      });
    }

    if (items.length === 0) {
      return NextResponse.json({ error: 'No valid file items found in upload.' }, { status: 400 });
    }

    const result = await uploadProjectFiles(context.params.id, user, items);
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'File upload failed.' }, { status: 500 });
  }
}
