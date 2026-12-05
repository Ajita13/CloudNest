'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, History, Rocket, RotateCcw, Terminal, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import { formatBytes, formatRelativeTime } from '@/lib/utils/format';

interface DeploymentsHistoryListProps {
  deployments: EnrichedDeployment[];
  showProjectName?: boolean;
  onRolledBack?: (updated: EnrichedDeployment) => void;
  onRedeployed?: (created: EnrichedDeployment) => void;
  onDeleted?: (deploymentId: string) => void;
}

export function DeploymentsHistoryList({
  deployments,
  showProjectName = true,
  onRolledBack,
  onRedeployed,
  onDeleted,
}: DeploymentsHistoryListProps) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleRollback = async (dep: EnrichedDeployment) => {
    setBusyId(dep.id);
    try {
      const res = await fetch(`/api/deployments/${dep.id}/rollback`, { method: 'POST' });
      const data = (await res.json()) as {
        deployment?: EnrichedDeployment;
        error?: string;
      };
      if (!res.ok || !data.deployment) {
        throw new Error(data.error ?? 'Rollback failed.');
      }
      toast.success(`Rolled back "${dep.projectName}" to v${dep.version}!`);
      onRolledBack?.(data.deployment);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to rollback.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRedeploy = async (dep: EnrichedDeployment) => {
    setBusyId(dep.id);
    try {
      const res = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: dep.projectId,
          commitMessage: `Redeploy from v${dep.version}`,
        }),
      });
      const data = (await res.json()) as {
        deployment?: EnrichedDeployment;
        error?: string;
      };
      if (!res.ok || !data.deployment) {
        throw new Error(data.error ?? 'Redeploy failed.');
      }
      toast.success(`Started deployment v${data.deployment.version}!`);
      onRedeployed?.(data.deployment);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to redeploy.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (dep: EnrichedDeployment) => {
    setBusyId(dep.id);
    try {
      const res = await fetch(`/api/deployments/${dep.id}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to delete deployment.');
      }
      toast.success(`Deleted deployment v${dep.version}.`);
      onDeleted?.(dep.id);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete deployment.');
    } finally {
      setBusyId(null);
    }
  };

  if (deployments.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No deployments yet"
        description="Click Deploy to snapshot and optimize your project files into a live version."
      />
    );
  }

  return (
    <Card className="divide-y divide-border/60">
      {deployments.map((dep) => {
        const canRollback =
          !dep.isActive &&
          (dep.status === 'superseded' || dep.status === 'ready' || dep.status === 'live');
        const busy = busyId === dep.id;

        return (
          <div
            key={dep.id}
            className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {showProjectName ? (
                  <Link
                    href={`/dashboard/projects/${dep.projectId}`}
                    className="font-display text-sm font-semibold text-foreground hover:text-[#E5142B]"
                  >
                    {dep.projectName}
                  </Link>
                ) : null}
                <Badge variant="outline">v{dep.version}</Badge>
                <Badge
                  variant={
                    dep.isActive ? 'success' : dep.status === 'failed' ? 'destructive' : 'secondary'
                  }
                  className="capitalize"
                >
                  {dep.isActive ? 'Active Live' : dep.status}
                </Badge>
              </div>

              <p className="truncate text-xs text-muted-foreground">
                {dep.commitMessage || `Release v${dep.version}`} &bull; {dep.fileCount} files &bull;{' '}
                {formatBytes(dep.totalBytes)}
                {dep.buildDurationMs !== null
                  ? ` • ${(dep.buildDurationMs / 1000).toFixed(2)}s`
                  : ''}{' '}
                &bull; {formatRelativeTime(dep.createdAt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dep.isActive ? (
                <Button asChild variant="glass" size="sm">
                  <a href={dep.liveUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Live
                  </a>
                </Button>
              ) : null}

              <Button asChild variant="ghost" size="sm">
                <Link href={`/dashboard/deployments/${dep.id}`}>
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  Logs
                </Link>
              </Button>

              {canRollback ? (
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleRollback(dep)}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Rollback
                </Button>
              ) : null}

              <Button
                type="button"
                variant="glass"
                size="sm"
                disabled={busy}
                onClick={() => void handleRedeploy(dep)}
              >
                <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                Redeploy
              </Button>

              {!dep.isActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={`Delete deployment v${dep.version}`}
                  onClick={() => void handleDelete(dep)}
                  className="h-8 w-8 text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
