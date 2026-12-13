import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Files,
  FolderKanban,
  Globe,
  HardDrive,
  LayoutDashboard,
  LayoutTemplate,
  Rocket,
  Settings,
} from 'lucide-react';

export interface DashboardNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  keywords: string[];
}

export const DASHBOARD_NAV_ITEMS: DashboardNavItem[] = [
  {
    label: 'Overview',
    href: '/dashboard',
    icon: LayoutDashboard,
    keywords: ['home', 'summary', 'stats', 'dashboard'],
  },
  {
    label: 'Projects',
    href: '/dashboard/projects',
    icon: FolderKanban,
    keywords: ['sites', 'apps', 'create', 'builder'],
  },
  {
    label: 'Files',
    href: '/dashboard/files',
    icon: Files,
    keywords: ['assets', 'uploads', 'zip'],
  },
  {
    label: 'Storage',
    href: '/dashboard/storage',
    icon: HardDrive,
    keywords: ['storage', 'quota', 'minio', 'cleanup', 'retention'],
  },
  {
    label: 'Deployments',
    href: '/dashboard/deployments',
    icon: Rocket,
    keywords: ['builds', 'releases', 'logs', 'rollback'],
  },
  {
    label: 'Domains',
    href: '/dashboard/domains',
    icon: Globe,
    keywords: ['dns', 'ssl', 'subdomain', 'custom'],
  },
  {
    label: 'Analytics',
    href: '/dashboard/analytics',
    icon: BarChart3,
    keywords: ['visits', 'traffic', 'views', 'bandwidth'],
  },
  {
    label: 'Templates',
    href: '/dashboard/templates',
    icon: LayoutTemplate,
    keywords: ['starter', 'themes', 'gallery'],
  },
  {
    label: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
    keywords: ['preferences', 'theme', 'account', 'profile'],
  },
];

export const MOBILE_BOTTOM_NAV_HREFS = [
  '/dashboard',
  '/dashboard/projects',
  '/dashboard/deployments',
  '/dashboard/analytics',
] as const;
