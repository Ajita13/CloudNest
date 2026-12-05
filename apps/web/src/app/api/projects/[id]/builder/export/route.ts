import { NextResponse } from 'next/server';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { builderDocumentSchema } from '@/lib/builder/types';
import { getAdminDb } from '@/lib/firebase/admin';
import { uploadProjectFiles } from '@/lib/firebase/files';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import type { ProjectDoc } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

/** Compiles BuilderDocument into clean HTML/CSS and writes files into Firebase Storage. */
export async function POST(request: Request, context: { params: { id: string } }) {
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

    const compiled = compileBuilderToFiles(parsed.data);
    const uploadResult = await uploadProjectFiles(
      context.params.id,
      user,
      compiled.map((file) => ({
        relativePath: file.relativePath,
        buffer: Buffer.from(file.content, 'utf-8'),
      })),
    );

    return NextResponse.json({
      exportedFiles: uploadResult.uploaded,
      storageUsed: uploadResult.storageUsed,
      projectTotalBytes: uploadResult.projectTotalBytes,
    });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to export HTML/CSS files.' }, { status: 500 });
  }
}
