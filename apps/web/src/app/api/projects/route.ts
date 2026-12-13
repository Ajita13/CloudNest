import { NextResponse } from 'next/server';
import { generateWebsiteBuilderWithAi } from '@/lib/ai/site-generator';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { seedRuntimeDatabaseForProject, type RuntimeDb } from '@/lib/firebase/app-runtime';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  createProjectForUser,
  listUserProjects,
  ProjectRepositoryError,
} from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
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
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = createProjectInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid project payload.' },
        { status: 400 },
      );
    }

    if (parsed.data.sourceType === 'ai') {
      const env = getServerEnv();
      const generated = await generateWebsiteBuilderWithAi({
        projectName: parsed.data.name,
        projectSlug: parsed.data.slug,
        prompt: parsed.data.aiPrompt || parsed.data.description,
        options: parsed.data.aiOptions,
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
      });

      const project = await createProjectForUser(user, parsed.data);
      const compiled = compileBuilderToFiles(generated.builderDocument);
      const uploadResult = await uploadProjectFiles(
        project.id,
        user,
        compiled.map((f) => ({
          relativePath: f.relativePath,
          buffer: Buffer.from(f.content, 'utf-8'),
        })),
      );

      const now = new Date().toISOString();
      const db = getAdminDb();
      if (db) {
        await seedRuntimeDatabaseForProject(
          db as unknown as RuntimeDb,
          project.id,
          generated.architecture,
        );
        await db.collection('projects').doc(project.id).set(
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
      }

      return NextResponse.json(
        {
          project: {
            ...project,
            builderState: generated.builderDocument,
            appArchitecture: generated.architecture,
            verificationReport: generated.verificationReport,
            totalBytes: uploadResult.projectTotalBytes,
            updatedAt: now,
          },
          blueprint: generated.blueprint,
          architecture: generated.architecture,
          verificationReport: generated.verificationReport,
          generationMeta: {
            domain: generated.architecture.domain,
            source: generated.source,
            modelUsed: generated.modelUsed,
          },
        },
        { status: 201 },
      );
    }

    const project = await createProjectForUser(user, parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to create project.' }, { status: 500 });
  }
}
