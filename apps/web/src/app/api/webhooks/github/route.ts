import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { deployProject } from '@/lib/firebase/deployments';
import { uploadProjectFiles } from '@/lib/firebase/files';
import {
  runProjectMutationTransaction,
  withProjectMutationLease,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { extractGitHubRepoArchive, verifyGitHubWebhookSignature } from '@/lib/github/archive';
import { fetchGitHubRepoZipball, getDecryptedGitHubToken } from '@/lib/github/client';
import type { ProjectDoc, UserDoc } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

interface GitHubPushPayload {
  ref?: string;
  repository?: {
    name?: string;
    full_name?: string;
    owner?: { login?: string; name?: string };
  };
  head_commit?: {
    id?: string;
    message?: string;
  };
}

/** Handles GitHub push webhooks with HMAC-SHA256 signature verification to auto-deploy matching projects. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-hub-signature-256');
  const event = request.headers.get('x-github-event') ?? 'push';
  const secret = getServerEnv().GITHUB_WEBHOOK_SECRET;

  if (!verifyGitHubWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Invalid or missing webhook signature.' }, { status: 401 });
  }

  if (event === 'ping') {
    return NextResponse.json({ ok: true, event: 'ping' });
  }

  if (event !== 'push') {
    return NextResponse.json({ ok: true, ignoredEvent: event });
  }

  let payload: GitHubPushPayload;
  try {
    payload = JSON.parse(rawBody) as GitHubPushPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON webhook body.' }, { status: 400 });
  }

  const ref = payload.ref ?? '';
  if (!ref.startsWith('refs/heads/')) {
    return NextResponse.json({ ok: true, ignoredRef: ref });
  }

  const pushedBranch = ref.slice('refs/heads/'.length);
  const fullName = payload.repository?.full_name ?? '';
  const [owner, repo] = fullName.split('/');
  if (!owner || !repo) {
    return NextResponse.json(
      { error: 'Missing repository owner/name in payload.' },
      { status: 400 },
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ error: 'Firestore is not configured.' }, { status: 503 });
  }

  const projectsSnap = await db
    .collection('projects')
    .where('githubRepo.owner', '==', owner)
    .where('githubRepo.repo', '==', repo)
    .get();

  const matchingProjects = projectsSnap.docs
    .map((d) => d.data() as ProjectDoc)
    .filter((proj) => proj.githubRepo?.autoDeploy && proj.githubRepo.branch === pushedBranch);

  if (matchingProjects.length === 0) {
    return NextResponse.json({ ok: true, triggered: 0 });
  }

  const commitSha = payload.head_commit?.id?.slice(0, 7) ?? null;
  const commitMsg =
    payload.head_commit?.message?.split('\n')[0] ||
    `Auto-deploy push to ${owner}/${repo}@${pushedBranch}`;

  const triggeredDeployments: string[] = [];
  const blockedDeletingProjectIds: string[] = [];
  const txDb = db as unknown as ProjectTransactionDb;

  for (const proj of matchingProjects) {
    if (proj.status === 'deleting') {
      blockedDeletingProjectIds.push(proj.id);
      continue;
    }

    try {
      await withProjectMutationLease(
        {
          db: txDb,
          projectId: proj.id,
          uid: proj.ownerId,
          action: 'updated via GitHub webhook',
          createError: (message, status) => new ProjectRepositoryError(message, status),
        },
        async () => {
          const userSnap = await db.collection('users').doc(proj.ownerId).get();
          if (!userSnap.exists) return;
          const ownerUser = userSnap.data() as UserDoc;

          const token = await getDecryptedGitHubToken(ownerUser.uid);
          const zipBuffer = await fetchGitHubRepoZipball(token, owner, repo, pushedBranch);
          const extracted = await extractGitHubRepoArchive(
            zipBuffer,
            proj.githubRepo?.rootDir ?? '/',
          );

          if (extracted.entries.length === 0) return;

          await uploadProjectFiles(
            proj.id,
            ownerUser,
            extracted.entries.map((entry) => ({
              relativePath: entry.file.path,
              buffer: entry.buffer,
            })),
          );

          const deployment = await deployProject(ownerUser, {
            projectId: proj.id,
            commitMessage: commitSha ? `${commitMsg} (${commitSha})` : commitMsg,
          });

          await runProjectMutationTransaction({
            db: txDb,
            projectId: proj.id,
            uid: proj.ownerId,
            action: 'updated via GitHub webhook',
            missingAsConflict: true,
            createError: (message, status) => new ProjectRepositoryError(message, status),
            mutate: async ({ tx, projectRef, project: latestProject }) => {
              const latestRepo =
                (latestProject as Partial<ProjectDoc>).githubRepo ?? proj.githubRepo;
              tx.set(
                projectRef,
                {
                  githubRepo: {
                    ...latestRepo,
                    lastSyncedSha: payload.head_commit?.id ?? null,
                  },
                  updatedAt: new Date().toISOString(),
                },
                { merge: true },
              );
            },
          });

          triggeredDeployments.push(deployment.id);
        },
      );
    } catch (err: unknown) {
      if (err instanceof ProjectRepositoryError && err.status === 409) {
        blockedDeletingProjectIds.push(proj.id);
        continue;
      }
      throw err;
    }
  }

  if (triggeredDeployments.length === 0 && blockedDeletingProjectIds.length > 0) {
    return NextResponse.json(
      {
        error: 'Project deletion is pending and cannot accept webhook writes.',
        blockedProjectIds: blockedDeletingProjectIds,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    triggered: triggeredDeployments.length,
    deploymentIds: triggeredDeployments,
    ...(blockedDeletingProjectIds.length > 0
      ? { skippedDeletingProjectIds: blockedDeletingProjectIds }
      : {}),
  });
}
