'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Eye,
  Globe2,
  Link2,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { downloadCsvFile } from '@/lib/utils/csv';
import type {
  AnalyticsBreakdownItem,
  AnalyticsProjectOption,
  AnalyticsRange,
  AnalyticsReport,
} from '@/lib/firebase/analytics';

interface AnalyticsViewProps {
  /** Lock the view to a specific project (when rendered inside Project Detail). */
  projectId?: string;
}

const RANGE_OPTIONS: { value: AnalyticsRange; label: string }[] = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
];

const DEVICE_COLORS: Record<'desktop' | 'mobile' | 'tablet', string> = {
  desktop: '#E5142B',
  mobile: '#0B0B0E',
  tablet: '#888888',
};

function BreakdownList({
  title,
  description,
  icon: Icon,
  items,
  emptyLabel,
}: {
  title: string;
  description: string;
  icon: typeof Globe2;
  items: AnalyticsBreakdownItem[];
  emptyLabel: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.name} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-foreground">{item.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
                    {item.count.toLocaleString()} ({item.percentage}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEEEEE] dark:bg-[#2A2A30]">
                  <div
                    className="h-full rounded-full bg-[#E5142B] transition-all duration-500"
                    style={{ width: `${Math.max(4, item.percentage)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function AnalyticsView({ projectId }: AnalyticsViewProps) {
  const uidPrefix = useId().replace(/:/g, '');
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId ?? 'all');
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [projects, setProjects] = useState<AnalyticsProjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveProjectId =
    projectId ?? (selectedProjectId === 'all' ? undefined : selectedProjectId);

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({ range });
        if (effectiveProjectId) {
          params.set('projectId', effectiveProjectId);
        }

        const res = await fetch(`/api/analytics?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          report?: AnalyticsReport;
          projects?: AnalyticsProjectOption[];
          error?: string;
        };

        if (!res.ok || !data.report) {
          throw new Error(data.error || 'Failed to load analytics.');
        }

        setReport(data.report);
        if (data.projects) {
          setProjects(data.projects);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load analytics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [effectiveProjectId, range],
  );

  useEffect(() => {
    void loadAnalytics(false);
  }, [loadAnalytics]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadAnalytics(true);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [loadAnalytics]);

  if (loading && !report) {
    return <PageSkeleton />;
  }

  if (error && !report) {
    return <ErrorState message={error} onRetry={() => void loadAnalytics(false)} />;
  }

  const activeDevices = (report?.devices ?? []).filter((d) => d.value > 0);
  const hasTraffic = (report?.summary.pageviews ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5142B]/30 bg-[#E5142B]/10 px-3 py-1 text-xs font-semibold text-[#E5142B]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#E5142B] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#E5142B]" />
            </span>
            <span className="tabular-nums">
              {(report?.summary.liveVisitors ?? 0).toLocaleString()} live now
            </span>
          </div>

          <Badge variant="outline" className="gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Cookie-free • Zero IP storage
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!projectId && (
            <select
              aria-label="Filter analytics by project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-9 rounded-xl border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="all">All Projects ({projects.length})</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({proj.slug})
                </option>
              ))}
            </select>
          )}

          <div
            role="tablist"
            aria-label="Analytics time range"
            className="inline-flex rounded-xl border border-border bg-card p-1"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(opt.value)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#E5142B] text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadAnalytics(true)}
            disabled={refreshing}
            aria-label="Refresh analytics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!report || !hasTraffic}
            onClick={() => {
              if (!report) return;
              const rows: Array<Array<string | number>> = [
                ...report.timeSeries.map((pt) => [
                  'Timeline',
                  pt.dateKey,
                  pt.label,
                  pt.pageviews,
                  pt.visitors,
                ]),
                ...report.topPages.map((pg) => [
                  'Top Page',
                  pg.name,
                  `${pg.percentage}%`,
                  pg.count,
                  pg.count,
                ]),
                ...report.referrers.map((ref) => [
                  'Referrer',
                  ref.name,
                  `${ref.percentage}%`,
                  ref.count,
                  ref.count,
                ]),
              ];
              downloadCsvFile(
                `cloudnest-analytics-${report.range}`,
                ['Section', 'Key', 'Label / Share', 'Pageviews / Hits', 'Visitors'],
                rows,
              );
            }}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Unique Visitors
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {(report?.summary.uniqueVisitors ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {report?.summary.avgViewsPerVisitor ?? 0} views / visitor
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#E5142B]/10 text-[#E5142B]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Page Views
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {(report?.summary.pageviews ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Window: {range}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#E5142B]/10 text-[#E5142B]">
              <Eye className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Live Visitors
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums">
                {(report?.summary.liveVisitors ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Active in last 5 min</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#E5142B]/10 text-[#E5142B]">
              <Activity className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between pt-6">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Top Page & Referrer
              </p>
              <p className="mt-2 truncate text-lg font-bold">{report?.summary.topPage ?? '—'}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                Ref: {report?.summary.topReferrer ?? '—'}
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#E5142B]/10 text-[#E5142B]">
              <Link2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {!hasTraffic ? (
        <EmptyState
          icon={BarChart3}
          title="No traffic recorded in this period"
          description="Deploy your site and open its live URL at /s/<slug>. CloudNest automatically injects our cookie-free analytics beacon into every HTML page."
        />
      ) : (
        <>
          {/* Area Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Visitors & Page Views</CardTitle>
              <CardDescription>
                {range === '24h'
                  ? 'Hourly traffic across the trailing 24 UTC hours'
                  : `Daily unique visitors and page views over the last ${range}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={report?.timeSeries ?? []}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id={`${uidPrefix}-pv`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#E5142B" stopOpacity={0.34} />
                        <stop offset="95%" stopColor="#E5142B" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id={`${uidPrefix}-uv`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#888888" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#888888" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(136,136,136,0.18)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#888888', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#888888', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#101014',
                        border: '1px solid #2A2A30',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#FFFFFF',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="pageviews"
                      name="Page Views"
                      stroke="#E5142B"
                      strokeWidth={2.4}
                      fillOpacity={1}
                      fill={`url(#${uidPrefix}-pv)`}
                    />
                    <Area
                      type="monotone"
                      dataKey="visitors"
                      name="Visitors"
                      stroke="#888888"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill={`url(#${uidPrefix}-uv)`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Bar + Pie Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Top Pages</CardTitle>
                <CardDescription>Most visited routes across deployed HTML assets</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={(report?.topPages ?? []).slice(0, 6)}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 12, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id={`${uidPrefix}-bar`} x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#E5142B" />
                          <stop offset="100%" stopColor="#C20F23" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(136,136,136,0.18)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: '#888888', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={110}
                        tick={{ fill: '#888888', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#101014',
                          border: '1px solid #2A2A30',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#FFFFFF',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Views"
                        fill={`url(#${uidPrefix}-bar)`}
                        radius={[0, 8, 8, 0]}
                        barSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>Devices</CardTitle>
                    <CardDescription>Viewport & device family share</CardDescription>
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <MonitorSmartphone className="h-4 w-4" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={activeDevices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={4}
                      >
                        {activeDevices.map((slice) => (
                          <Cell
                            key={slice.key}
                            fill={DEVICE_COLORS[slice.key]}
                            stroke="transparent"
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#101014',
                          border: '1px solid #2A2A30',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#FFFFFF',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 space-y-2">
                  {(report?.devices ?? []).map((slice) => (
                    <div key={slice.key} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: DEVICE_COLORS[slice.key] }}
                        />
                        {slice.name}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {slice.value.toLocaleString()} ({slice.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Countries, Referrers & Browsers */}
          <div className="grid gap-6 md:grid-cols-3">
            <BreakdownList
              title="Countries"
              description="Visitor regions inferred from edge headers"
              icon={Globe2}
              items={report?.countries ?? []}
              emptyLabel="No geographic data yet."
            />
            <BreakdownList
              title="Referrers"
              description="External sites and direct visits"
              icon={Link2}
              items={report?.referrers ?? []}
              emptyLabel="No referrer data yet."
            />
            <BreakdownList
              title="Browsers"
              description="Coarse browser family distribution"
              icon={BarChart3}
              items={report?.browsers ?? []}
              emptyLabel="No browser data yet."
            />
          </div>
        </>
      )}
    </div>
  );
}
