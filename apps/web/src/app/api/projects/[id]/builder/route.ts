import { NextResponse } from 'next/server';
import { builderDocumentSchema } from '@/lib/builder/types';
import { getAdminDb } from '@/lib/firebase/admin';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import type { ProjectDoc } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

/** Saves the visual builder draft state to Firestore projects/{id}.builderState. */
export async function PUT(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = getAdminDb();
    if (!db) {
      throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
    }

    const projectRef = db.collection('projects').doc(context.params.id);
    const snap = await projectRef.get();
    if (!snap.exists) {
      throw new ProjectRepositoryError('Project not found.', 404);
    }

    const project = snap.data() as ProjectDoc;
    if (project.ownerId !== user.uid) {
      throw new ProjectRepositoryError('Forbidden.', 403);
    }

    const body = (await request.json()) as unknown;
    const parsed = builderDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid builder state.' },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    await projectRef.set(
      {
        builderState: parsed.data,
        updatedAt: now,
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, updatedAt: now });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to save builder draft.' }, { status: 500 });
  }
}
