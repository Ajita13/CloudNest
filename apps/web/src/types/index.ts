export type {
  AnalyticsDoc,
  DeploymentDoc,
  DomainDoc,
  FileDoc,
  ProjectDoc,
  SlugReservationDoc,
  UserDoc,
} from '@/lib/schemas/firestore';

export type ThemePreference = 'dark' | 'light' | 'system';

export interface NavItem {
  label: string;
  href: string;
  badge?: string;
}
