import 'server-only';

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  computeDailyVisitorHash,
  detectBrowserName,
  detectDeviceCategory,
  extractCountryFromHeaders,
  normalizeReferrerHost,
  normalizeTrackedPath,
} from '@/lib/analytics/parse';
import type { AnalyticsDoc } from '@/lib/schemas/firestore';

export type AnalyticsRange = '24h' | '7d' | '30d';

export interface AnalyticsTimePoint {
  label: string;
  dateKey: string;
  pageviews: number;
  visitors: number;
}

export interface AnalyticsBreakdownItem {
  name: string;
  count: number;
  percentage: number;
}

export interface AnalyticsDeviceSlice {
  name: 'Desktop' | 'Mobile' | 'Tablet';
  key: 'desktop' | 'mobile' | 'tablet';
  value: number;
  percentage: number;
}

export interface AnalyticsProjectOption {
  id: string;
  name: string;
  slug: string;
}

export interface AnalyticsReport {
  range: AnalyticsRange;
  projectId: string | null;
  summary: {
    pageviews: number;
    uniqueVisitors: number;
    liveVisitors: number;
    topReferrer: string;
    topPage: string;
    avgViewsPerVisitor: number;
  };
  timeSeries: AnalyticsTimePoint[];
  topPages: AnalyticsBreakdownItem[];
  countries: AnalyticsBreakdownItem[];
  referrers: AnalyticsBreakdownItem[];
  browsers: AnalyticsBreakdownItem[];
  devices: AnalyticsDeviceSlice[];
}

export interface TrackPageViewInput {
  slug: string;
  path?: string;
  referrer?: string;
  screenWidth?: number;
  userAgent: string;
  ip: string;
  headers: Headers;
}

const LIVE_WINDOW_MS = 5 * 60 * 1000;
const MAX_STORED_VISITOR_HASHES = 5000;

function formatUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildDateRangeKeys(days: number, now: Date): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(now.getTime() - offset * 86_400_000);
    keys.push(formatUtcDateKey(d));
  }
  return keys;
}

function toBreakdown(counts: Record<string, number>, limit = 8): AnalyticsBreakdownItem[] {
  const entries = Object.entries(counts).filter(([, count]) => count > 0);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({
      name,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }));
}

function mergeRecordCounts(
  target: Record<string, number>,
  source: Record<string, number> | undefined,
): void {
  if (!source) return;
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'number' && value > 0) {
      target[key] = (target[key] ?? 0) + value;
    }
  }
}

/**
 * Records a privacy-friendly page view into `analytics/{projectId}_{YYYY-MM-DD}`.
 * Stores zero cookies and hashes IP + User-Agent with a daily UTC salt.
 */
export async function trackPageView(input: TrackPageViewInput): Promise<boolean> {
  const db = getAdminDb();
  if (!db) return false;
  const normalizedSlug = input.slug.trim().toLowerCase();
  if (!normalizedSlug) return false;

  const slugSnap = await db.collection('slugs').doc(normalizedSlug).get();
  if (!slugSnap.exists) {
    return false;
  }

  const slugData = slugSnap.data() as { projectId?: string; ownerId?: string } | undefined;
  const projectId = slugData?.projectId;
  const ownerId = slugData?.ownerId;
  if (!projectId || !ownerId) {
    return false;
  }

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const dateKey = formatUtcDateKey(now);
  const hourKey = String(now.getUTCHours()).padStart(2, '0');

  const trackedPath = normalizeTrackedPath(input.path, normalizedSlug);
  const referrerHost = normalizeReferrerHost(input.referrer, normalizedSlug);
  const device = detectDeviceCategory(input.userAgent, input.screenWidth);
  const browser = detectBrowserName(input.userAgent);
  const country = extractCountryFromHeaders(input.headers);
  const visitorHash = computeDailyVisitorHash(input.ip, input.userAgent, dateKey);

  const analyticsRef = db.collection('analytics').doc(`${projectId}_${dateKey}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(analyticsRef);
    const existing = snap.exists ? (snap.data() as Partial<AnalyticsDoc>) : undefined;

    const existingHashes = Array.isArray(existing?.visitorHashes) ? existing.visitorHashes : [];
    const isKnownToday = existingHashes.includes(visitorHash);
    const nextVisitorHashes =
      !isKnownToday && existingHashes.length < MAX_STORED_VISITOR_HASHES
        ? [...existingHashes, visitorHash]
        : existingHashes;

    const nextUniqueVisitors = (existing?.uniqueVisitors ?? 0) + (isKnownToday ? 0 : 1);

    const nextPaths = { ...(existing?.paths ?? {}) };
    nextPaths[trackedPath] = (nextPaths[trackedPath] ?? 0) + 1;

    const nextReferrers = { ...(existing?.referrers ?? {}) };
    nextReferrers[referrerHost] = (nextReferrers[referrerHost] ?? 0) + 1;

    const nextCountries = { ...(existing?.countries ?? {}) };
    nextCountries[country] = (nextCountries[country] ?? 0) + 1;

    const nextBrowsers = { ...(existing?.browsers ?? {}) };
    nextBrowsers[browser] = (nextBrowsers[browser] ?? 0) + 1;

    const nextHourly = { ...(existing?.hourly ?? {}) };
    nextHourly[hourKey] = (nextHourly[hourKey] ?? 0) + 1;

    const existingDevices = existing?.devices ?? { desktop: 0, mobile: 0, tablet: 0 };
    const nextDevices = {
      desktop: existingDevices.desktop + (device === 'desktop' ? 1 : 0),
      mobile: existingDevices.mobile + (device === 'mobile' ? 1 : 0),
      tablet: existingDevices.tablet + (device === 'tablet' ? 1 : 0),
    };

    const cutoffMs = nowMs - LIVE_WINDOW_MS;
    const nextActiveVisitors: Record<string, number> = {};
    for (const [hash, ts] of Object.entries(existing?.activeVisitors ?? {})) {
      if (typeof ts === 'number' && ts >= cutoffMs) {
        nextActiveVisitors[hash] = ts;
      }
    }
    nextActiveVisitors[visitorHash] = nowMs;

    const nextDoc: AnalyticsDoc = {
      id: `${projectId}_${dateKey}`,
      projectId,
      ownerId,
      date: dateKey,
      pageviews: (existing?.pageviews ?? 0) + 1,
      uniqueVisitors: nextUniqueVisitors,
      bandwidthBytes: existing?.bandwidthBytes ?? 0,
      paths: nextPaths,
      referrers: nextReferrers,
      countries: nextCountries,
      browsers: nextBrowsers,
      hourly: nextHourly,
      devices: nextDevices,
      visitorHashes: nextVisitorHashes,
      activeVisitors: nextActiveVisitors,
      updatedAt: nowIso,
    };

    tx.set(analyticsRef, nextDoc);
  });

  await db
    .collection('projects')
    .doc(projectId)
    .update({
      'stats.totalVisits': FieldValue.increment(1),
      updatedAt: nowIso,
    })
    .catch(() => undefined);

  return true;
}

/** Queries aggregated analytics across all owned projects or one selected project. */
export async function queryAnalyticsReport(
  uid: string,
  options: { range: AnalyticsRange; projectId?: string | null },
): Promise<{ report: AnalyticsReport; projects: AnalyticsProjectOption[] }> {
  const db = getAdminDb();
  if (!db) {
    const emptyDayCount = options.range === '30d' ? 30 : options.range === '7d' ? 7 : 24;
    const emptyNow = new Date();
    const emptySeries: AnalyticsTimePoint[] =
      options.range === '24h'
        ? Array.from({ length: 24 }, (_, idx) => {
            const hourStr = String((emptyNow.getUTCHours() - (23 - idx) + 24) % 24).padStart(
              2,
              '0',
            );
            return { label: `${hourStr}:00`, dateKey: hourStr, pageviews: 0, visitors: 0 };
          })
        : buildDateRangeKeys(emptyDayCount, emptyNow).map((dateKey) => ({
            label: new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }),
            dateKey,
            pageviews: 0,
            visitors: 0,
          }));

    return {
      projects: [],
      report: {
        range: options.range,
        projectId: options.projectId?.trim() || null,
        summary: {
          pageviews: 0,
          uniqueVisitors: 0,
          liveVisitors: 0,
          topReferrer: '—',
          topPage: '—',
          avgViewsPerVisitor: 0,
        },
        timeSeries: emptySeries,
        topPages: [],
        countries: [],
        referrers: [],
        browsers: [],
        devices: [
          { name: 'Desktop', key: 'desktop', value: 0, percentage: 0 },
          { name: 'Mobile', key: 'mobile', value: 0, percentage: 0 },
          { name: 'Tablet', key: 'tablet', value: 0, percentage: 0 },
        ],
      },
    };
  }

  const projectsSnap = await db.collection('projects').where('ownerId', '==', uid).get();

  const projects: AnalyticsProjectOption[] = projectsSnap.docs
    .map((doc) => {
      const data = doc.data() as { id?: string; name?: string; slug?: string };
      return {
        id: data.id ?? doc.id,
        name: data.name ?? 'Untitled Site',
        slug: data.slug ?? doc.id,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const targetProjectId = options.projectId?.trim() || null;
  if (targetProjectId && !projects.some((p) => p.id === targetProjectId)) {
    throw new ProjectRepositoryError('Project not found.', 404);
  }

  const analyticsSnap = await db.collection('analytics').where('ownerId', '==', uid).get();

  const allDocs: AnalyticsDoc[] = analyticsSnap.docs
    .map((doc) => doc.data() as AnalyticsDoc)
    .filter((doc) => !targetProjectId || doc.projectId === targetProjectId);

  const now = new Date();
  const nowMs = now.getTime();
  const liveCutoffMs = nowMs - LIVE_WINDOW_MS;

  const liveHashSet = new Set<string>();
  for (const doc of allDocs) {
    for (const [hash, ts] of Object.entries(doc.activeVisitors ?? {})) {
      if (typeof ts === 'number' && ts >= liveCutoffMs) {
        liveHashSet.add(hash);
      }
    }
  }

  const dayCount = options.range === '30d' ? 30 : options.range === '7d' ? 7 : 2;
  const dateKeys = buildDateRangeKeys(dayCount, now);
  const includedKeySet = new Set(dateKeys);

  const docsInRange = allDocs.filter((doc) => includedKeySet.has(doc.date));

  const pathCounts: Record<string, number> = {};
  const countryCounts: Record<string, number> = {};
  const referrerCounts: Record<string, number> = {};
  const browserCounts: Record<string, number> = {};
  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };

  let totalPageviews = 0;
  let totalUniqueVisitors = 0;

  for (const doc of docsInRange) {
    totalPageviews += doc.pageviews ?? 0;
    totalUniqueVisitors += doc.uniqueVisitors ?? 0;
    mergeRecordCounts(pathCounts, doc.paths);
    mergeRecordCounts(countryCounts, doc.countries);
    mergeRecordCounts(referrerCounts, doc.referrers);
    mergeRecordCounts(browserCounts, doc.browsers);
    deviceCounts.desktop += doc.devices?.desktop ?? 0;
    deviceCounts.mobile += doc.devices?.mobile ?? 0;
    deviceCounts.tablet += doc.devices?.tablet ?? 0;
  }

  let timeSeries: AnalyticsTimePoint[];

  if (options.range === '24h') {
    const yesterdayKey = dateKeys[0] ?? formatUtcDateKey(now);
    const todayKey = dateKeys[1] ?? formatUtcDateKey(now);
    const currentUtcHour = now.getUTCHours();

    const byDateHourly = new Map<string, Record<string, number>>();
    for (const doc of docsInRange) {
      const target = byDateHourly.get(doc.date) ?? {};
      mergeRecordCounts(target, doc.hourly);
      byDateHourly.set(doc.date, target);
    }

    timeSeries = [];
    for (let i = 23; i >= 0; i -= 1) {
      const slotHour = (currentUtcHour - i + 24) % 24;
      const isYesterday = currentUtcHour - i < 0;
      const slotDateKey = isYesterday ? yesterdayKey : todayKey;
      const hourStr = String(slotHour).padStart(2, '0');
      const views = byDateHourly.get(slotDateKey)?.[hourStr] ?? 0;

      timeSeries.push({
        label: `${hourStr}:00`,
        dateKey: `${slotDateKey} ${hourStr}:00 UTC`,
        pageviews: views,
        visitors: views > 0 ? Math.max(1, Math.round(views * 0.72)) : 0,
      });
    }
  } else {
    const byDateTotals = new Map<string, { pageviews: number; visitors: number }>();
    for (const doc of docsInRange) {
      const existing = byDateTotals.get(doc.date) ?? { pageviews: 0, visitors: 0 };
      byDateTotals.set(doc.date, {
        pageviews: existing.pageviews + (doc.pageviews ?? 0),
        visitors: existing.visitors + (doc.uniqueVisitors ?? 0),
      });
    }

    timeSeries = dateKeys.map((dateKey) => {
      const totals = byDateTotals.get(dateKey) ?? { pageviews: 0, visitors: 0 };
      const shortLabel = new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      return {
        label: shortLabel,
        dateKey,
        pageviews: totals.pageviews,
        visitors: totals.visitors,
      };
    });
  }

  const topPages = toBreakdown(pathCounts);
  const countries = toBreakdown(countryCounts);
  const referrers = toBreakdown(referrerCounts);
  const browsers = toBreakdown(browserCounts);

  const totalDeviceHits = deviceCounts.desktop + deviceCounts.mobile + deviceCounts.tablet;
  const devices: AnalyticsDeviceSlice[] = [
    {
      name: 'Desktop',
      key: 'desktop',
      value: deviceCounts.desktop,
      percentage:
        totalDeviceHits > 0 ? Math.round((deviceCounts.desktop / totalDeviceHits) * 100) : 0,
    },
    {
      name: 'Mobile',
      key: 'mobile',
      value: deviceCounts.mobile,
      percentage:
        totalDeviceHits > 0 ? Math.round((deviceCounts.mobile / totalDeviceHits) * 100) : 0,
    },
    {
      name: 'Tablet',
      key: 'tablet',
      value: deviceCounts.tablet,
      percentage:
        totalDeviceHits > 0 ? Math.round((deviceCounts.tablet / totalDeviceHits) * 100) : 0,
    },
  ];

  const report: AnalyticsReport = {
    range: options.range,
    projectId: targetProjectId,
    summary: {
      pageviews: totalPageviews,
      uniqueVisitors: totalUniqueVisitors,
      liveVisitors: liveHashSet.size,
      topReferrer: referrers[0]?.name ?? '—',
      topPage: topPages[0]?.name ?? '—',
      avgViewsPerVisitor:
        totalUniqueVisitors > 0 ? Number((totalPageviews / totalUniqueVisitors).toFixed(1)) : 0,
    },
    timeSeries,
    topPages,
    countries,
    referrers,
    browsers,
    devices,
  };

  return { report, projects };
}
