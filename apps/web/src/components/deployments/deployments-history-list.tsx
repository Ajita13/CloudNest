'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  GitCompare,
  History,
  Loader2,
  Rocket,
  RotateCcw,
  Search,
  Terminal,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useToast } from '@/hooks/use-toast';
import type { DeploymentDiffReport, EnrichedDeployment } from '@/lib/firebase/deployments';
import { formatBytes, formatRelativeTime } from '@/lib/utils/format';

const DEPLOYMENTS_PAGE_SIZE = 10;

interface DeploymentsHistoryListProps {
  deployments: EnrichedDeployment[];
  showProjectName?: boolean;
  actionsDisabled?: boolean;
  onRolledBack?: (updated: EnrichedDeployment) => void;
  onRedeployed?: (created: EnrichedDeployment) => void;
  onDeleted?: (deploymentId: string) => void;
}

export function DeploymentsHistoryList({
  deployments,
  showProjectName = true,
  actionsDisabled = false,
  onRolledBack,
  onRedeployed,
  onDeleted,
}: DeploymentsHistoryListProps) {
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState('');
  const [compareRightId, setCompareRightId] = useState('');
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<DeploymentDiffReport | null>(null);

  const filteredDeployments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...deployments]
      .filter((dep) => {
        if (statusFilter === 'active' && !dep.isActive) return false;
        if (statusFilter !== 'all' && statusFilter !== 'active' && dep.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          dep.projectName.toLowerCase().includes(q) ||
          (dep.commitMessage ?? '').toLowerCase().includes(q) ||
          `v${dep.version}`.includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'oldest'
          ? a.createdAt.localeCompare(b.createdAt)
          : b.createdAt.localeCompare(a.createdAt),
      );
  }, [deployments, search, statusFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredDeployments.length / DEPLOYMENTS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedDeployments = filteredDeployments.slice(
    (currentPage - 1) * DEPLOYMENTS_PAGE_SIZE,
    currentPage * DEPLOYMENTS_PAGE_SIZE,
  );

  const handleRollback = async (dep: EnrichedDeployment) => {
    if (actionsDisabled) return;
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
    if (actionsDisabled) return;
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
    if (actionsDisabled) return;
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

  const comparablePairs = useMemo(() => {
    const byProject = new Map<string, EnrichedDeployment[]>();
    for (const d of deployments) {
      const list = byProject.get(d.projectId) ?? [];
      list.push(d);
      byProject.set(d.projectId, list);
    }
    return Array.from(byProject.values()).find((list) => list.length >= 2) ?? null;
  }, [deployments]);

  const runComparison = async (leftId: string, rightId: string) => {
    if (!leftId || !rightId || leftId === rightId) return;
    setComparing(true);
    try {
      const res = await fetch(
        `/api/deployments/compare?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json()) as { comparison?: DeploymentDiffReport; error?: string };
      if (!res.ok || !data.comparison) {
        throw new Error(data.error ?? 'Unable to compare deployments.');
      }
      setComparison(data.comparison);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to compare deployments.');
    } finally {
      setComparing(false);
    }
  };

  const openCompareModal = () => {
    if (!comparablePairs || comparablePairs.length < 2) return;
    const sorted = [...comparablePairs].sort((a, b) => b.version - a.version);
    const right = sorted[0]!;
    const left = sorted[1]!;
    setCompareLeftId(left.id);
    setCompareRightId(right.id);
    setComparison(null);
    setCompareOpen(true);
    void runComparison(left.id, right.id);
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
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border/70 bg-card/55 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by project, version, or commit..."
            className="pl-9"
            aria-label="Filter deployments"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter deployment status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-2xl border border-input bg-background/60 px-3 text-xs font-medium text-foreground"
          >
            <option value="all">All statuses</option>
            <option value="active">Active Live</option>
            <option value="live">Live / Ready</option>
            <option value="superseded">Superseded</option>
            <option value="failed">Failed</option>
            <option value="building">Building</option>
          </select>
          <select
            aria-label="Sort deployments"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest')}
            className="h-9 rounded-2xl border border-input bg-background/60 px-3 text-xs font-medium text-foreground"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          {comparablePairs ? (
            <Button type="button" variant="glass" size="sm" onClick={openCompareModal}>
              <GitCompare className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
              Compare Versions
            </Button>
          ) : null}
        </div>
      </div>

      {filteredDeployments.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching deployments"
          description="Try clearing your search query or switching the deployment status filter."
        />
      ) : (
        <Card className="divide-y divide-border/60">
          {paginatedDeployments.map((dep) => {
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
                        dep.isActive
                          ? 'success'
                          : dep.status === 'failed'
                            ? 'destructive'
                            : 'secondary'
                      }
                      className="capitalize"
                    >
                      {dep.isActive ? 'Active Live' : dep.status}
                    </Badge>
                  </div>

                  <p className="truncate text-xs text-muted-foreground">
                    {dep.commitMessage || `Release v${dep.version}`} &bull; {dep.fileCount} files{' '}
                    &bull; {formatBytes(dep.totalBytes)}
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
                      disabled={busy || actionsDisabled}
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
                    disabled={busy || actionsDisabled}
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
                      disabled={busy || actionsDisabled}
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
      )}

      <PaginationControls
        page={currentPage}
        pageSize={DEPLOYMENTS_PAGE_SIZE}
        totalItems={filteredDeployments.length}
        onPageChange={setPage}
        itemLabel="deployments"
      />

      <Modal open={compareOpen} onOpenChange={setCompareOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Compare Deployment Versions
            </ModalTitle>
            <ModalDescription>
              Inspect added, modified, and removed files between two immutable releases of the same
              project.
            </ModalDescription>
          </ModalHeader>

          {comparablePairs ? (
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Base Version
                  </label>
                  <select
                    aria-label="Base version"
                    value={compareLeftId}
                    onChange={(e) => {
                      setCompareLeftId(e.target.value);
                      void runComparison(e.target.value, compareRightId);
                    }}
                    className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                  >
                    {comparablePairs.map((d) => (
                      <option key={d.id} value={d.id}>
                        v{d.version} — {d.commitMessage || d.status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Target Version
                  </label>
                  <select
                    aria-label="Target version"
                    value={compareRightId}
                    onChange={(e) => {
                      setCompareRightId(e.target.value);
                      void runComparison(compareLeftId, e.target.value);
                    }}
                    className="h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs"
                  >
                    {comparablePairs.map((d) => (
                      <option key={d.id} value={d.id}>
                        v{d.version} — {d.commitMessage || d.status}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {comparing ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E5142B]" aria-hidden="true" />
                  Computing snapshot diff...
                </div>
              ) : comparison ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-background/50 p-3 text-xs">
                    <Badge variant="success">+{comparison.diff.summary.added} added</Badge>
                    <Badge variant="warning">~{comparison.diff.summary.modified} modified</Badge>
                    <Badge variant="destructive">-{comparison.diff.summary.removed} removed</Badge>
                    <Badge variant="outline">{comparison.diff.summary.unchanged} unchanged</Badge>
                    <span className="ml-auto font-mono text-muted-foreground">
                      Delta: {comparison.diff.summary.totalDeltaBytes >= 0 ? '+' : ''}
                      {formatBytes(Math.abs(comparison.diff.summary.totalDeltaBytes))}
                    </span>
                  </div>

                  <div className="max-h-64 divide-y divide-border/60 overflow-y-auto rounded-xl border border-border/70">
                    {comparison.diff.entries.length === 0 ? (
                      <p className="p-4 text-center text-xs text-muted-foreground">
                        Snapshot file manifest unavailable for these releases. Size change:{' '}
                        {formatBytes(
                          Math.abs(comparison.right.totalBytes - comparison.left.totalBytes),
                        )}
                        .
                      </p>
                    ) : (
                      comparison.diff.entries.map((entry) => (
                        <div
                          key={entry.path}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Badge
                              variant={
                                entry.status === 'added'
                                  ? 'success'
                                  : entry.status === 'removed'
                                    ? 'destructive'
                                    : entry.status === 'modified'
                                      ? 'warning'
                                      : 'outline'
                              }
                              className="w-20 justify-center uppercase"
                            >
                              {entry.status}
                            </Badge>
                            <span className="truncate font-mono text-foreground">{entry.path}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {entry.sizeDeltaBytes >= 0 ? '+' : ''}
                            {entry.sizeDeltaBytes} B
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </ModalContent>
      </Modal>
    </div>
  );
}
