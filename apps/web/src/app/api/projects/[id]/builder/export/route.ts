import { NextResponse } from 'next/server';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { builderDocumentSchema } from '@/lib/builder/types';
import { getAdminDb } from '@/lib/firebase/admin';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

/** Compiles BuilderDocument into clean HTML/CSS and writes files into Firebase Storage with transactional guards. */
export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getAdminDb();
    if (!db) {
      throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
    }
    const txDb = db as unknown as ProjectTransactionDb;

    const body = await parseJsonBody(request);
    const parsed = builderDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid builder state.' },
        { status: 400 },
      );
    }

    return await withProjectMutationLease(
      {
        db: txDb,
        projectId: context.params.id,
        uid: user.uid,
        action: 'exported',
        createError: (message, status) => new ProjectRepositoryError(message, status),
      },
      async () => {
        const compiled = compileBuilderToFiles(parsed.data);
        const uploadResult = await uploadProjectFiles(
          context.params.id,
          user,
          compiled.map((file) => ({
            relativePath: file.relativePath,
            buffer: Buffer.from(file.content, 'utf-8'),
          })),
        );

        await runProjectMutationTransaction({
          db: txDb,
          projectId: context.params.id,
          uid: user.uid,
          action: 'exported',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx, projectRef }) => {
            const now = new Date().toISOString();
            tx.set(
              projectRef,
              {
                builderState: parsed.data,
                updatedAt: now,
              },
              { merge: true },
            );
          },
        });

        return NextResponse.json({
          exportedFiles: uploadResult.uploaded,
          storageUsed: uploadResult.storageUsed,
          projectTotalBytes: uploadResult.projectTotalBytes,
        });
      },
    );
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to export HTML/CSS files.' }, { status: 500 });
  }
}
