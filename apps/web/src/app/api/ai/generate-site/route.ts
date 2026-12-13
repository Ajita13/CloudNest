import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  generateWebsiteBuilderWithAi,
  regenerateBuilderSectionWithAi,
} from '@/lib/ai/site-generator';
import { aiSiteGenerationOptionsSchema } from '@/lib/ai/website-blueprint';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { builderDocumentSchema } from '@/lib/builder/types';
import { getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { seedRuntimeDatabaseForProject, type RuntimeDb } from '@/lib/firebase/app-runtime';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import type { ProjectDoc } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

const generateSiteInputSchema = z.object({
  projectId: z.string().trim().min(1).optional(),
  projectName: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters.')
    .max(100)
    .optional(),
  prompt: z.string().trim().max(1200).optional().default(''),
  options: aiSiteGenerationOptionsSchema.optional(),
  targetSectionId: z.string().trim().min(1).max(60).optional(),
  currentDocument: builderDocumentSchema.optional(),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = generateSiteInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid website generation request.' },
        { status: 400 },
      );
    }

    const env = getServerEnv();
    const { projectId, prompt, options, targetSectionId, currentDocument } = parsed.data;

    if (targetSectionId && currentDocument) {
      const regen = await regenerateBuilderSectionWithAi({
        projectName: parsed.data.projectName ?? 'CloudNest Website',
        sectionId: targetSectionId,
        instructions: prompt || 'Improve clarity, copy, and visual polish for this section.',
        currentDocument,
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
      });
      return NextResponse.json({
        regeneratedBlock: regen.block,
        sectionId: targetSectionId,
        source: regen.source,
        modelUsed: regen.modelUsed,
      });
    }

    if (!projectId) {
      const name = parsed.data.projectName ?? 'CloudNest Website';
      const generated = await generateWebsiteBuilderWithAi({
        projectName: name,
        prompt,
        options,
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
      });
      return NextResponse.json({
        builderState: generated.builderDocument,
        blueprint: generated.blueprint,
        architecture: generated.architecture,
        verificationReport: generated.verificationReport,
        domain: generated.architecture.domain,
        source: generated.source,
        modelUsed: generated.modelUsed,
      });
    }

    const db = getAdminDb();
    if (!db) {
      throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
    }

    const projSnap = await db.collection('projects').doc(projectId).get();
    if (!projSnap.exists) {
      throw new ProjectRepositoryError('Project not found.', 404);
    }
    const existingProject = projSnap.data() as ProjectDoc;
    if (existingProject.ownerId !== user.uid) {
      throw new ProjectRepositoryError('Forbidden.', 403);
    }

    const effectiveName = parsed.data.projectName ?? existingProject.name;
    const effectivePrompt = prompt || existingProject.description || '';

    const generated = await generateWebsiteBuilderWithAi({
      projectName: effectiveName,
      projectSlug: existingProject.slug,
      prompt: effectivePrompt,
      options,
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
    });

    const txDb = db as unknown as ProjectTransactionDb;
    return await withProjectMutationLease(
      {
        db: txDb,
        projectId,
        uid: user.uid,
        action: 'updated with AI-generated website',
        createError: (message, status) => new ProjectRepositoryError(message, status),
      },
      async () => {
        const compiled = compileBuilderToFiles(generated.builderDocument);
        const uploadResult = await uploadProjectFiles(
          projectId,
          user,
          compiled.map((f) => ({
            relativePath: f.relativePath,
            buffer: Buffer.from(f.content, 'utf-8'),
          })),
        );

        await seedRuntimeDatabaseForProject(
          db as unknown as RuntimeDb,
          projectId,
          generated.architecture,
        );

        await runProjectMutationTransaction({
          db: txDb,
          projectId,
          uid: user.uid,
          action: 'updated with AI-generated website',
          missingAsConflict: true,
          createError: (message, status) => new ProjectRepositoryError(message, status),
          mutate: async ({ tx, projectRef }) => {
            const now = new Date().toISOString();
            tx.set(
              projectRef,
              {
                builderState: generated.builderDocument,
                websiteBlueprint: generated.blueprint,
                appArchitecture: generated.architecture,
                verificationReport: generated.verificationReport,
                totalBytes: uploadResult.projectTotalBytes,
                updatedAt: now,
              },
              { merge: true },
            );
          },
        });

        return NextResponse.json({
          builderState: generated.builderDocument,
          blueprint: generated.blueprint,
          architecture: generated.architecture,
          verificationReport: generated.verificationReport,
          exportedFiles: uploadResult.uploaded,
          projectTotalBytes: uploadResult.projectTotalBytes,
          domain: generated.architecture.domain,
          source: generated.source,
          modelUsed: generated.modelUsed,
        });
      },
    );
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to generate website content.' }, { status: 500 });
  }
}
