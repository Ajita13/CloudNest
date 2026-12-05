'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Activity,
  ExternalLink,
  FolderKanban,
  FolderPlus,
  GitBranch,
  Globe,
  RefreshCw,
  Rocket,
  Upload,
  Users,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import type { DashboardOverviewData } from '@/lib/firebase/dashboard';
import type { DeploymentDoc, ProjectDoc, UserDoc } from '@/lib/schemas/firestore';
import { formatBytes, formatRelativeTime } from '@/lib/utils/format';
import { StorageRing } from './storage-ring';
import { UsageChart } from './usage-chart';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getProjectStatusVariant(
  status: ProjectDoc['status'],
): 'success' | 'warning' | 'destructive' | 'secondary' {
  if (status === 'live') return 'success';
  if (status === 'building') return 'warning';
  if (status === 'failed') return 'destructive';
  return 'secondary';
}

function getDeploymentStatusVariant(
  status: DeploymentDoc['status'],
): 'success' | 'warning' | 'destructive' | 'secondary' {
  if (status === 'ready') return 'success';
  if (status === 'building' || status === 'queued') return 'warning';
  if (status === 'failed') return 'destructive';
  return 'secondary';
}

export function DashboardOverviewClient({ user }: { user: UserDoc }) {
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const greeting = useMemo(() => getTimeGreeting(), []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/dashboard/overview', { cache: 'no-store' });
      const json = (await response.json()) as {
        overview?: DashboardOverviewData;
        error?: string;
      };
      if (!response.ok || !json.overview) {
        throw new Error(json.error ?? `Failed to load dashboard (${response.status})`);
      }
      setData(json.overview);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <div className="space-y-8">
      {/* Greeting + Quick Actions */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant="gradient" className="capitalize">
              {user.plan} Plan
            </Badge>
            <span className="text-xs text-muted-foreground">Personal Cloud Workspace</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting}, {user.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor live sites, recent deployments, and storage consumption at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild variant="gradient" size="sm">
            <Link href="/dashboard/projects?action=new">
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              New Project
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link href="/dashboard/projects?action=zip">
              <Upload className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Upload ZIP
            </Link>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link href="/dashboard/projects?action=github">
              <GitBranch className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Import from GitHub
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void loadOverview()}
            aria-label="Refresh dashboard metrics"
            title="Refresh dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <PageSkeleton cards={4} label="Loading dashboard metrics" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadOverview()} />
      ) : data ? (
        <>
          {/* 4 Stat Cards */}
          <section
            aria-label="Workspace statistics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card hoverGlow className="h-full">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardDescription>Total Sites</CardDescription>
                  <FolderKanban className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <p className="font-display text-3xl font-bold">{data.stats.totalSites}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {data.stats.liveSites} live &bull; {user.limits.maxProjects} max on {user.plan}
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 }}
            >
              <Card hoverGlow className="h-full">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardDescription>Live Deployments</CardDescription>
                  <Rocket className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <p className="font-display text-3xl font-bold">{data.stats.liveDeployments}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Serving active bundles on Storage
                  </p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
            >
              <Card hoverGlow className="flex h-full items-center justify-between p-6">
                <div>
                  <CardDescription>Storage Used</CardDescription>
                  <p className="mt-1.5 font-display text-2xl font-bold">
                    {formatBytes(data.stats.storageUsed)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    of {formatBytes(data.stats.storageLimit)}
                  </p>
                </div>
                <StorageRing
                  usedBytes={data.stats.storageUsed}
                  limitBytes={data.stats.storageLimit}
                />
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
            >
              <Card hoverGlow className="h-full">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardDescription>Total Visits</CardDescription>
                  <Users className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  <p className="font-display text-3xl font-bold">
                    {data.stats.totalVisits.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Across all active domains</p>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          {/* Recharts Usage Chart */}
          <UsageChart data={data.usageSeries} totalVisits={data.stats.totalVisits} />

          {/* Recent Projects + Deployment Activity Feed */}
          <div className="grid gap-6 xl:grid-cols-12">
            {/* Recent Projects */}
            <section aria-label="Recent projects" className="space-y-4 xl:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Recent Projects</h2>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/projects">View all</Link>
                </Button>
              </div>

              {data.recentProjects.length === 0 ? (
                <EmptyState
                  icon={FolderPlus}
                  title="No projects yet"
                  description="Create a project from templates, open the visual builder, or import a ZIP/GitHub repository."
                  action={
                    <Button asChild variant="gradient" size="sm">
                      <Link href="/dashboard/projects?action=new">Create First Site</Link>
                    </Button>
                  }
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {data.recentProjects.map((project) => (
                    <Card key={project.id} hoverGlow className="flex flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-base font-semibold text-foreground">
                              {project.name}
                            </h3>
                            <p className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-xs text-[#E5142B]">
                              <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {project.liveUrl}
                            </p>
                          </div>
                          <Badge
                            variant={getProjectStatusVariant(project.status)}
                            className="capitalize"
                          >
                            {project.status}
                          </Badge>
                        </div>
                        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">
                          {project.description || `Source: ${project.sourceType}`}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                        <span>Updated {formatRelativeTime(project.updatedAt)}</span>
                        <Link
                          href={`/dashboard/projects/${project.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-[#E5142B] hover:text-[#C20F23]"
                        >
                          Open <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Deployment Activity */}
            <section aria-label="Recent deployment activity" className="space-y-4 xl:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Deployment Activity</h2>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/deployments">History</Link>
                </Button>
              </div>

              {data.recentDeployments.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No deployments recorded"
                  description="Once you publish a site from the builder, template, or ZIP importer, build logs and versions appear here."
                />
              ) : (
                <Card className="divide-y divide-border/60">
                  {data.recentDeployments.map((dep) => (
                    <div key={dep.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {dep.projectName}
                          </span>
                          <Badge variant="outline">v{dep.version}</Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {dep.sourceType} &bull; {dep.fileCount} files &bull;{' '}
                          {formatRelativeTime(dep.createdAt)}
                        </p>
                      </div>

                      <Badge
                        variant={getDeploymentStatusVariant(dep.status)}
                        className="capitalize"
                      >
                        {dep.status}
                      </Badge>
                    </div>
                  ))}
                </Card>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
