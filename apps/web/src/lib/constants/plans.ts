import type { UserDoc } from '@/lib/schemas/firestore';

export const MB = 1024 * 1024;
export const GB = 1024 * 1024 * 1024;

export const PLAN_LIMITS: Record<
  UserDoc['plan'],
  { maxProjects: number; maxStorageBytes: number; maxCustomDomains: number }
> = {
  free: {
    maxProjects: 5,
    maxStorageBytes: 500 * MB, // 500 MB
    maxCustomDomains: 1,
  },
  pro: {
    maxProjects: 100,
    maxStorageBytes: 10 * GB, // 10 GB
    maxCustomDomains: 10,
  },
  team: {
    maxProjects: 500,
    maxStorageBytes: 50 * GB, // 50 GB
    maxCustomDomains: 50,
  },
};

export interface PlanCatalogItem {
  id: UserDoc['plan'];
  name: string;
  tagline: string;
  priceMonthlyUsd: number;
  priceMonthlyInrPaise: number;
  badge?: string;
  features: string[];
}

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Everything to build and launch personal sites.',
    priceMonthlyUsd: 0,
    priceMonthlyInrPaise: 0,
    features: [
      'Up to 5 active projects',
      '500 MB cloud asset storage',
      '1 custom domain with SSL',
      'Visual Website Builder & 12 templates',
      'Cookie-free site analytics',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For creators, freelancers, and growing brands.',
    priceMonthlyUsd: 19,
    priceMonthlyInrPaise: 149900,
    badge: 'Most Popular',
    features: [
      'Up to 100 projects',
      '10 GB cloud asset storage',
      '10 custom domains with auto SSL',
      'GitHub auto-deploy webhooks & Rollbacks',
      'Personal API tokens & priority builds',
    ],
  },
  {
    id: 'team',
    name: 'Team',
    tagline: 'High-volume capacity for studios and agencies.',
    priceMonthlyUsd: 49,
    priceMonthlyInrPaise: 399900,
    badge: 'Scale',
    features: [
      'Up to 500 projects',
      '50 GB cloud asset storage',
      '50 custom domains with auto SSL',
      'Unlimited team deployments & rollbacks',
      'Full API access & audit activity logs',
    ],
  },
];

export const ACCENT_COLOR_PRESETS: Record<
  UserDoc['accentColor'],
  { label: string; swatch: string; primaryHsl: string; accentHsl: string; ringHsl: string }
> = {
  blue: {
    label: 'Electric Blue',
    swatch: '#3B82F6',
    primaryHsl: '217 91% 60%',
    accentHsl: '258 90% 66%',
    ringHsl: '224 91% 64%',
  },
  violet: {
    label: 'Cosmic Violet',
    swatch: '#8B5CF6',
    primaryHsl: '258 90% 66%',
    accentHsl: '280 85% 65%',
    ringHsl: '258 90% 68%',
  },
  emerald: {
    label: 'Neon Emerald',
    swatch: '#10B981',
    primaryHsl: '160 84% 39%',
    accentHsl: '173 80% 40%',
    ringHsl: '160 84% 45%',
  },
  amber: {
    label: 'Solar Amber',
    swatch: '#F59E0B',
    primaryHsl: '38 92% 50%',
    accentHsl: '25 95% 53%',
    ringHsl: '38 92% 55%',
  },
  rose: {
    label: 'CloudNest Crimson',
    swatch: '#E5142B',
    primaryHsl: '354 84% 49%',
    accentHsl: '354 84% 49%',
    ringHsl: '354 84% 49%',
  },
};
