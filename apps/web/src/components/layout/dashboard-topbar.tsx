'use client';

import { Menu, Search } from 'lucide-react';
import { UserAvatarMenu } from '@/components/auth/user-avatar-menu';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import type { UserDoc } from '@/lib/schemas/firestore';
import { useUiStore } from '@/store/use-ui-store';
import { NotificationCenter } from './notification-center';

interface DashboardTopbarProps {
  user: UserDoc;
  onOpenMobileDrawer: () => void;
}

export function DashboardTopbar({ user, onOpenMobileDrawer }: DashboardTopbarProps) {
  const setCommandPaletteOpen = useUiStore((state) => state.setCommandPaletteOpen);

  return (
    <header className="sticky top-0 z-30 border-b border-[#2A2A30] bg-[#0B0B0E] text-white">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenMobileDrawer}
            aria-label="Open navigation menu"
            className="border-[#2A2A30] bg-[#101014] text-white hover:bg-[#1A1A20] md:hidden"
          >
            <Menu className="h-4 w-4 text-[#E5142B]" />
          </Button>

          <div className="md:hidden">
            <Logo size="sm" showText={false} textTone="light" />
          </div>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Open global search and command palette"
            className="flex h-10 w-full max-w-md items-center justify-between gap-3 rounded-[10px] border border-[#2A2A30] bg-[#08080A] px-3.5 text-sm text-[#888888] transition-all hover:border-[#E5142B]/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Search className="h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />
              <span className="truncate">Search projects, files, or actions...</span>
            </span>
            <kbd className="hidden rounded-[6px] border border-[#2A2A30] bg-[#101014] px-2 py-0.5 font-mono text-[11px] text-[#888888] sm:inline">
              ⌘K
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <NotificationCenter />
          <ThemeToggle onDarkChrome />
          <UserAvatarMenu initialUser={user} onDarkChrome />
        </div>
      </div>
    </header>
  );
}
