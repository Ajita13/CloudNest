import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { deployProject } from '@/lib/firebase/deployments';
import { uploadProjectFiles } from '@/lib/firebase/files';
import { createProjectForUser, ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { extractGitHubRepoArchive } from '@/lib/github/archive';
import { fetchGitHubRepoZipball, getDecryptedGitHubToken } from '@/lib/github/client';
import { slugSchema, type ProjectDoc } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

const importRepoSchema = z.object({
  projectId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2).max(80).optional(),
  slug: slugSchema.optional(),
  owner: z.string().trim().min(1),
  repo: z.string().trim().min(1),
  branch: z.string().trim().min(1).default('main'),
  outputDir: z.string().trim().default('/'),
  autoDeploy: z.boolean().default(true),
  deployImmediately: z.boolean().default(true),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = importRepoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid GitHub import payload.' },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const db = getAdminDb();
    if (!db) {
      throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
    }

    let project: ProjectDoc;
    if (input.projectId) {
      const snap = await db.collection('projects').doc(input.projectId).get();
      if (!snap.exists) {
        throw new ProjectRepositoryError('Project not found.', 404);
      }
      project = snap.data() as ProjectDoc;
      if (project.ownerId !== user.uid) {
        throw new ProjectRepositoryError('Forbidden.', 403);
      }
    } else {
      if (!input.name || !input.slug) {
        return NextResponse.json(
          { error: 'Project name and slug are required when creating a new project.' },
          { status: 400 },
        );
      }
      project = await createProjectForUser(user, {
        name: input.name,
        slug: input.slug,
        description: `Imported from ${input.owner}/${input.repo} (${input.branch})`,
        sourceType: 'github',
        framework: 'static',
        templateId: null,
      });
    }

    const token = await getDecryptedGitHubToken(user.uid);
    const zipBuffer = await fetchGitHubRepoZipball(token, input.owner, input.repo, input.branch);
    const extracted = await extractGitHubRepoArchive(zipBuffer, input.outputDir);

    if (extracted.entries.length === 0) {
      throw new ProjectRepositoryError(
        `No valid static files found inside "${input.outputDir || '/'}". Check your build output folder.`,
        400,
      );
    }

    const uploadResult = await uploadProjectFiles(
      project.id,
      user,
      extracted.entries.map((entry) => ({
        relativePath: entry.file.path,
        buffer: entry.buffer,
      })),
    );

    const now = new Date().toISOString();
    const githubRepo = {
      owner: input.owner,
      repo: input.repo,
      branch: input.branch,
      rootDir: input.outputDir || '/',
      autoDeploy: input.autoDeploy,
      lastSyncedSha: null,
    };

    await db.collection('projects').doc(project.id).set(
      {
        sourceType: 'github',
        githubRepo,
        totalBytes: uploadResult.projectTotalBytes,
        updatedAt: now,
      },
      { merge: true },
    );

    const updatedProject: ProjectDoc = {
      ...project,
      sourceType: 'github',
      githubRepo,
      totalBytes: uploadResult.projectTotalBytes,
      updatedAt: now,
    };

    const deployment = input.deployImmediately
      ? await deployProject(user, {
          projectId: project.id,
          commitMessage: `Import ${input.owner}/${input.repo}@${input.branch}`,
        })
      : null;

    return NextResponse.json(
      {
        project: updatedProject,
        deployment,
        importedCount: uploadResult.uploaded.length,
        rejectedCount: extracted.rejected.length,
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'GitHub import failed.' },
      { status: 500 },
    );
  }
}
