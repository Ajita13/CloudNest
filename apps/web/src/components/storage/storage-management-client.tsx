'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Database,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';

interface UsagePayload {
  storageUsed: number;
  storageLimitBytes: number;
  plan?: string;
}

export function StorageManagementClient() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [usage, setUsage] = useState<UsagePayload | null>(null);
  const [search, setSearch] = useState('');
  const [pruningId, setPruningId] = useState<string | null>(null);

  const loadStorageData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projRes, usageRes] = await Promise.all([
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/billing/usage', { cache: 'no-store' }),
      ]);
      const projData = (await projRes.json()) as { projects?: ProjectDoc[]; error?: string };
      const usageData = (await usageRes.json()) as UsagePayload & { error?: string };
      if (!projRes.ok || !projData.projects) {
        throw new Error(projData.error ?? 'Unable to load projects storage.');
      }
      setProjects(projData.projects);
      if (usageRes.ok && typeof usageData.storageUsed === 'number') {
        setUsage(usageData);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load storage metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStorageData();
  }, [loadStorageData]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...projects]
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
      .sort((a, b) => b.totalBytes - a.totalBytes);
  }, [projects, search]);

  const totalAllocated = useMemo(
    () => projects.reduce((sum, p) => sum + (p.totalBytes || 0), 0),
    [projects],
  );

  const handlePruneRetention = async (project: ProjectDoc) => {
    setPruningId(project.id);
    try {
      const res = await fetch('/api/storage/retention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: project.id, keepCount: 5 }),
      });
      const data = (await res.json()) as { deletedIds?: string[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Retention cleanup failed.');
      }
      const count = data.deletedIds?.length ?? 0;
      toast.success(
        count > 0
          ? `Pruned ${count} older non-active deployment snapshot(s) from ${project.name}.`
          : `${project.name} is already within its retention window (active & latest 5 versions kept).`,
      );
      await loadStorageData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to prune retention.');
    } finally {
      setPruningId(null);
    }
  };

  if (loading) {
    return <PageSkeleton cards={2} label="Inspecting CloudNest object storage quotas" />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadStorageData()} />;
  }

  const usedBytes = usage?.storageUsed ?? totalAllocated;
  const limitBytes = usage?.storageLimitBytes ?? 500 * 1024 * 1024;
  const pct = Math.min(100, Math.round((usedBytes / Math.max(1, limitBytes)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Storage Management</h1>
          <p className="text-sm text-muted-foreground">
            Monitor immutable release snapshots, project byte usage, and automatic retention
            cleanup.
          </p>
        </div>
        <Button asChild variant="glass" size="sm">
          <Link href="/dashboard/files">
            <FolderOpen className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            Open Global Files
          </Link>
        </Button>
      </div>

      {/* Quota + Storage Architecture Summary */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <HardDrive className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Account Storage Quota
            </div>
            <Badge variant="outline" className="uppercase">
              {usage?.plan ?? 'free'} plan
            </Badge>
          </div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold">{formatBytes(usedBytes)}</span>
            <span className="text-xs text-muted-foreground">
              of {formatBytes(limitBytes)} ({pct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="brand-gradient h-full rounded-full transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Calculated transactionally across all uploaded source blobs across {projects.length}{' '}
            project(s).
          </p>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Database className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Zero-Budget Storage Isolation
            </div>
            <Badge variant="success">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Immutable Versioning
            </Badge>
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            <li>
              • Priority: Local MinIO S3 (`users/{'{uid}'}/projects/{'{id}'}`) → GCS → Firestore
              Blob Store fallback.
            </li>
            <li>• Firestore fallback caps: max 700 KB per file, 4 MB per project/deployment.</li>
            <li>
              • Retention safety: pruning never deletes your active live release
              (`activeDeploymentId`).
            </li>
          </ul>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter projects by name or slug..."
          className="pl-9"
          aria-label="Filter storage by project"
        />
      </div>

      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={HardDrive}
          title="No projects using storage yet"
          description="Create or generate a website project to inspect its source artifacts and deployment retention."
        />
      ) : (
        <Card className="divide-y divide-border/60">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/projects/${project.id}`}
                    className="font-display text-sm font-semibold text-foreground hover:text-[#E5142B]"
                  >
                    {project.name}
                  </Link>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    /{project.slug}
                  </Badge>
                  <Badge
                    variant={project.status === 'live' ? 'success' : 'secondary'}
                    className="capitalize"
                  >
                    {project.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Source footprint:{' '}
                  <strong className="text-foreground">{formatBytes(project.totalBytes)}</strong>{' '}
                  &bull; Active deployment: <code>{project.activeDeploymentId ?? 'none'}</code>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/dashboard/projects/${project.id}?tab=files`}>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect Files
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  loading={pruningId === project.id}
                  disabled={project.status === 'deleting'}
                  onClick={() => void handlePruneRetention(project)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                  Prune Old Releases
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
