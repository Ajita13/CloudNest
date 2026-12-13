import { NextResponse } from 'next/server';
import { builderDocumentSchema } from '@/lib/builder/types';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  runProjectMutationTransaction,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

/** Saves the visual builder draft state to Firestore projects/{id}.builderState atomically. */
export async function PUT(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getAdminDb();
    if (!db) {
      throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
    }

    const body = await parseJsonBody(request);
    const parsed = builderDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid builder state.' },
        { status: 400 },
      );
    }

    const updatedAt = await runProjectMutationTransaction({
      db: db as unknown as ProjectTransactionDb,
      projectId: context.params.id,
      uid: user.uid,
      action: 'modified via builder',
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
        return now;
      },
    });

    return NextResponse.json({ ok: true, updatedAt });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to save builder draft.' }, { status: 500 });
  }
}
