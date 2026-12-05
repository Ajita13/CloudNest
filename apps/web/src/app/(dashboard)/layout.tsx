import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect('/login?redirect=/dashboard');
  }

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
