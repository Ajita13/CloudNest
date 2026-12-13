'use client';

import { useState } from 'react';
import { OnboardingTourModal } from '@/components/onboarding/onboarding-tour-modal';
import type { UserDoc } from '@/lib/schemas/firestore';
import { AppearanceSync } from './appearance-sync';
import { CommandPalette } from './command-palette';
import { DashboardSidebar } from './dashboard-sidebar';
import { DashboardTopbar } from './dashboard-topbar';

export function DashboardShell({
  user,
  children,
}: Readonly<{
  user: UserDoc;
  children: React.ReactNode;
}>) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  return (
    <div className="cloudnest-backdrop flex min-h-screen">
      <DashboardSidebar
        user={user}
        mobileOpen={mobileDrawerOpen}
        onMobileOpen={() => setMobileDrawerOpen(true)}
        onMobileClose={() => setMobileDrawerOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar user={user} onOpenMobileDrawer={() => setMobileDrawerOpen(true)} />
        <main className="flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10">{children}</main>
      </div>

      <CommandPalette />
      <AppearanceSync initialAccent={user.accentColor ?? 'rose'} />
      <OnboardingTourModal user={user} />
    </div>
  );
}
