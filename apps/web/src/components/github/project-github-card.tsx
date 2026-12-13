'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, GitBranch, RefreshCw, Webhook } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import type { GitHubConnectionStatus } from '@/lib/github/client';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { GitHubImportModal } from './github-import-modal';

interface ProjectGitHubCardProps {
  project: ProjectDoc;
  onProjectUpdated: (project: ProjectDoc) => void;
  onDeploymentTriggered: (deployment: EnrichedDeployment) => void;
}

export function ProjectGitHubCard({
  project,
  onProjectUpdated,
  onDeploymentTriggered,
}: ProjectGitHubCardProps) {
  const toast = useToast();
  const [status, setStatus] = useState<GitHubConnectionStatus | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const isDeleting = project.status === 'deleting';

  useEffect(() => {
    fetch('/api/github/status', { cache: 'no-store' })
      .then(async (res) => {
        if (res.ok) setStatus((await res.json()) as GitHubConnectionStatus);
      })
      .catch(() => undefined);
  }, []);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/github`
      : '/api/webhooks/github';

  const handleToggleAutoDeploy = async () => {
    if (!project.githubRepo || isDeleting) return;
    setToggling(true);
    try {
      const nextRepo = {
        ...project.githubRepo,
        autoDeploy: !project.githubRepo.autoDeploy,
      };
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ githubRepo: nextRepo }),
      });
      const data = (await res.json()) as { project?: ProjectDoc; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to update auto-deploy setting.');
      }
      onProjectUpdated(data.project);
      toast.success(
        nextRepo.autoDeploy ? 'Auto-deploy on push enabled.' : 'Auto-deploy on push paused.',
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to update setting.');
    } finally {
      setToggling(false);
    }
  };

  const handleSyncNow = async () => {
    if (!project.githubRepo || isDeleting) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/github/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          owner: project.githubRepo.owner,
          repo: project.githubRepo.repo,
          branch: project.githubRepo.branch,
          outputDir: project.githubRepo.rootDir,
          autoDeploy: project.githubRepo.autoDeploy,
          deployImmediately: true,
        }),
      });
      const data = (await res.json()) as {
        project?: ProjectDoc;
        deployment?: EnrichedDeployment;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? 'Sync failed.');
      }
      onProjectUpdated(data.project);
      if (data.deployment) {
        onDeploymentTriggered(data.deployment);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to sync from GitHub.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <GitBranch className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            GitHub Repository &amp; Auto-Deploy
          </CardTitle>
          <CardDescription className="text-xs">
            Account status:{' '}
            {status?.connected ? (
              <span className="text-emerald-400">Connected as @{status.login}</span>
            ) : (
              <span>Not connected via OAuth (you can connect in Settings)</span>
            )}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {project.githubRepo ? (
            <Button
              type="button"
              variant="gradient"
              size="sm"
              disabled={isDeleting}
              loading={syncing}
              onClick={() => void handleSyncNow()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Sync &amp; Deploy
            </Button>
          ) : null}
          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting}
            onClick={() => setImportOpen(true)}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            {project.githubRepo ? 'Change Repo' : 'Import from GitHub'}
          </Button>
        </div>
      </CardHeader>

      {project.githubRepo ? (
        <CardContent className="space-y-3 border-t border-border/60 pt-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/40 px-4 py-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold text-foreground">
                  {project.githubRepo.owner}/{project.githubRepo.repo}
                </span>
                <Badge variant="outline">{project.githubRepo.branch}</Badge>
                <Badge variant="outline">dir: {project.githubRepo.rootDir || '/'}</Badge>
              </div>
              {project.githubRepo.lastSyncedSha ? (
                <p className="text-[11px] text-muted-foreground">
                  Last webhook commit:{' '}
                  <code className="text-[#E5142B]">
                    {project.githubRepo.lastSyncedSha.slice(0, 7)}
                  </code>
                </p>
              ) : null}
            </div>

            <Button
              type="button"
              variant={project.githubRepo.autoDeploy ? 'secondary' : 'outline'}
              size="sm"
              disabled={toggling || isDeleting}
              onClick={() => void handleToggleAutoDeploy()}
            >
              {project.githubRepo.autoDeploy ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Auto-Deploy On
                </>
              ) : (
                'Enable Auto-Deploy'
              )}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border bg-background/60 px-4 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <Webhook className="h-3.5 w-3.5 shrink-0 text-[#E5142B]" aria-hidden="true" />
              <span className="min-w-0 break-all">
                GitHub Webhook URL: <code className="break-all text-foreground">{webhookUrl}</code>
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(webhookUrl)
                  .then(() => toast.success('Copied webhook URL!'));
              }}
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copy
            </Button>
          </div>
        </CardContent>
      ) : null}

      <GitHubImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        existingProject={project}
        onImported={(res) => {
          onProjectUpdated(res.project);
          if (res.deployment) onDeploymentTriggered(res.deployment);
        }}
      />
    </Card>
  );
}
