import 'server-only';
import { getAdminDb } from '@/lib/firebase/admin';
import { buildPublicSiteUrl } from '@/lib/security/origin-isolation';
import type { AnalyticsDoc, DeploymentDoc, ProjectDoc, UserDoc } from '@/lib/schemas/firestore';

export interface UsagePoint {
  date: string;
  label: string;
  visits: number;
  bandwidthMb: number;
}

export interface DashboardOverviewData {
  stats: {
    totalSites: number;
    liveSites: number;
    liveDeployments: number;
    storageUsed: number;
    storageLimit: number;
    totalVisits: number;
  };
  recentProjects: ProjectDoc[];
  recentDeployments: Array<DeploymentDoc & { projectName: string; projectSlug: string }>;
  usageSeries: UsagePoint[];
}

function toIsoString(value: unknown, fallback: string): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function buildLast7DaysSkeleton(analyticsDocs: AnalyticsDoc[]): UsagePoint[] {
  const byDate = new Map<string, AnalyticsDoc>();
  for (const doc of analyticsDocs) {
    byDate.set(doc.date, doc);
  }

  const points: UsagePoint[] = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset),
    );
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const match = byDate.get(dateKey);
    points.push({
      date: dateKey,
      label,
      visits: match?.pageviews ?? 0,
      bandwidthMb: match ? Number((match.bandwidthBytes / (1024 * 1024)).toFixed(2)) : 0,
    });
  }
  return points;
}

/** Loads real owner-scoped projects, deployments, and analytics rollups from Firestore. */
export async function getDashboardOverview(user: UserDoc): Promise<DashboardOverviewData> {
  const db = getAdminDb();
  const emptySeries = buildLast7DaysSkeleton([]);

  if (!db) {
    return {
      stats: {
        totalSites: 0,
        liveSites: 0,
        liveDeployments: 0,
        storageUsed: user.storageUsed,
        storageLimit: user.limits.maxStorageBytes,
        totalVisits: 0,
      },
      recentProjects: [],
      recentDeployments: [],
      usageSeries: emptySeries,
    };
  }

  const nowIso = new Date().toISOString();

  const [projectsSnap, deploymentsSnap, analyticsSnap] = await Promise.all([
    db.collection('projects').where('ownerId', '==', user.uid).get(),
    db.collection('deployments').where('ownerId', '==', user.uid).get(),
    db.collection('analytics').where('ownerId', '==', user.uid).get(),
  ]);

  const projects: ProjectDoc[] = projectsSnap.docs
    .map((doc) => {
      const raw = doc.data() as Partial<ProjectDoc>;
      return {
        id: raw.id ?? doc.id,
        ownerId: raw.ownerId ?? user.uid,
        name: raw.name ?? 'Untitled Site',
        slug: raw.slug ?? doc.id,
        description: raw.description ?? '',
        sourceType: raw.sourceType ?? 'template',
        framework: raw.framework ?? 'static',
        templateId: raw.templateId ?? null,
        githubRepo: raw.githubRepo ?? null,
        builderState: raw.builderState ?? null,
        aiBlueprint: raw.aiBlueprint ?? null,
        activeDeploymentId: raw.activeDeploymentId ?? null,
        latestDeploymentId: raw.latestDeploymentId ?? null,
        status: raw.status ?? 'draft',
        liveUrl: buildPublicSiteUrl(raw.slug ?? doc.id),
        thumbnailUrl: raw.thumbnailUrl ?? null,
        totalBytes: raw.totalBytes ?? 0,
        deletingStartedAt: raw.deletingStartedAt ?? null,
        createdAt: toIsoString(raw.createdAt, nowIso),
        updatedAt: toIsoString(raw.updatedAt, nowIso),
        publishedAt: raw.publishedAt ? toIsoString(raw.publishedAt, nowIso) : null,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const projectById = new Map(projects.map((p) => [p.id, p]));

  const deployments: DeploymentDoc[] = deploymentsSnap.docs
    .map((doc) => {
      const raw = doc.data() as Partial<DeploymentDoc>;
      return {
        id: raw.id ?? doc.id,
        projectId: raw.projectId ?? '',
        ownerId: raw.ownerId ?? user.uid,
        version: raw.version ?? 1,
        sourceType: raw.sourceType ?? 'template',
        commitSha: raw.commitSha ?? null,
        commitMessage: raw.commitMessage ?? null,
        status: raw.status ?? 'ready',
        storagePrefix: raw.storagePrefix ?? '',
        entryFile: raw.entryFile ?? 'index.html',
        fileCount: raw.fileCount ?? 0,
        totalBytes: raw.totalBytes ?? 0,
        buildDurationMs: raw.buildDurationMs ?? null,
        logs: Array.isArray(raw.logs) ? raw.logs : [],
        errorMessage: raw.errorMessage ?? null,
        isActive: Boolean(raw.isActive),
        createdAt: toIsoString(raw.createdAt, nowIso),
        finishedAt: raw.finishedAt ? toIsoString(raw.finishedAt, nowIso) : null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const analyticsDocs: AnalyticsDoc[] = analyticsSnap.docs.map((doc) => {
    const raw = doc.data() as Partial<AnalyticsDoc>;
    return {
      id: raw.id ?? doc.id,
      projectId: raw.projectId ?? '',
      ownerId: raw.ownerId ?? user.uid,
      date: raw.date ?? nowIso.slice(0, 10),
      pageviews: raw.pageviews ?? 0,
      uniqueVisitors: raw.uniqueVisitors ?? 0,
      bandwidthBytes: raw.bandwidthBytes ?? 0,
      paths: raw.paths ?? {},
      referrers: raw.referrers ?? {},
      devices: raw.devices ?? { desktop: 0, mobile: 0, tablet: 0 },
      countries: raw.countries ?? {},
      browsers: raw.browsers ?? {},
      hourly: raw.hourly ?? {},
      visitorHashes: raw.visitorHashes ?? [],
      activeVisitors: raw.activeVisitors ?? {},
      updatedAt: toIsoString(raw.updatedAt, nowIso),
    };
  });

  const computedStorage = projects.reduce((sum, item) => sum + (item.totalBytes || 0), 0);
  const storageUsed = Math.max(user.storageUsed, computedStorage);
  const totalVisits = analyticsDocs.reduce((sum, item) => sum + item.pageviews, 0);
  const liveDeployments = deployments.filter(
    (d) => (d.status === 'live' || d.status === 'ready') && d.isActive,
  ).length;

  return {
    stats: {
      totalSites: projects.length,
      liveSites: projects.filter((p) => p.status === 'live').length,
      liveDeployments,
      storageUsed,
      storageLimit: user.limits.maxStorageBytes,
      totalVisits,
    },
    recentProjects: projects.slice(0, 6),
    recentDeployments: deployments.slice(0, 8).map((dep) => {
      const proj = projectById.get(dep.projectId);
      return {
        ...dep,
        projectName: proj?.name ?? 'CloudNest Site',
        projectSlug: proj?.slug ?? dep.projectId,
      };
    }),
    usageSeries: buildLast7DaysSkeleton(analyticsDocs),
  };
}
