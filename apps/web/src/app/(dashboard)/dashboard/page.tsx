import { DashboardOverviewClient } from '@/components/dashboard/overview-client';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export default async function DashboardPage() {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  return <DashboardOverviewClient user={user} />;
}
