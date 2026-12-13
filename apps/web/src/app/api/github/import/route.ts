import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { deployProject } from '@/lib/firebase/deployments';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { createProjectForUser, ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { extractGitHubRepoArchive } from '@/lib/github/archive';
import { fetchGitHubRepoZipball, getDecryptedGitHubToken } from '@/lib/github/client';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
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
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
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

    const executeImportForProject = async (targetProject: ProjectDoc) => {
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
        targetProject.id,
        user,
        extracted.entries.map((entry) => ({
          relativePath: entry.file.path,
          buffer: entry.buffer,
        })),
      );

      const githubRepo = {
        owner: input.owner,
        repo: input.repo,
        branch: input.branch,
        rootDir: input.outputDir || '/',
        autoDeploy: input.autoDeploy,
        lastSyncedSha: null,
      };

      const updatedProject = await runProjectMutationTransaction({
        db: db as unknown as ProjectTransactionDb,
        projectId: targetProject.id,
        uid: user.uid,
        action: 'updated via GitHub import',
        missingAsConflict: true,
        createError: (message, status) => new ProjectRepositoryError(message, status),
        mutate: async ({ tx, projectRef, project: latestProject }) => {
          const now = new Date().toISOString();
          tx.set(
            projectRef,
            {
              sourceType: 'github',
              githubRepo,
              totalBytes: uploadResult.projectTotalBytes,
              updatedAt: now,
            },
            { merge: true },
          );
          return {
            ...(latestProject as unknown as ProjectDoc),
            sourceType: 'github',
            githubRepo,
            totalBytes: uploadResult.projectTotalBytes,
            updatedAt: now,
          } satisfies ProjectDoc;
        },
      });

      const deployment = input.deployImmediately
        ? await deployProject(user, {
            projectId: targetProject.id,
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
    };

    if (input.projectId) {
      return await withProjectMutationLease(
        {
          db: db as unknown as ProjectTransactionDb,
          projectId: input.projectId,
          uid: user.uid,
          action: 'updated via GitHub import',
          createError: (message, status) => new ProjectRepositoryError(message, status),
        },
        async ({ project: leasedProject }) =>
          executeImportForProject(leasedProject as unknown as ProjectDoc),
      );
    }

    if (!input.name || !input.slug) {
      return NextResponse.json(
        { error: 'Project name and slug are required when creating a new project.' },
        { status: 400 },
      );
    }
    const createdProject = await createProjectForUser(user, {
      name: input.name,
      slug: input.slug,
      description: `Imported from ${input.owner}/${input.repo} (${input.branch})`,
      sourceType: 'github',
      framework: 'static',
      templateId: null,
    });
    return await executeImportForProject(createdProject);
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'GitHub import failed.' },
      { status: 500 },
    );
  }
}
