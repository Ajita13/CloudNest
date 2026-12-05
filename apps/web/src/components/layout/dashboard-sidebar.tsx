'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Menu, X } from 'lucide-react';
import { Logo } from '@/components/shared/logo';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { UserDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { useUiStore } from '@/store/use-ui-store';
import { DASHBOARD_NAV_ITEMS, MOBILE_BOTTOM_NAV_HREFS } from './dashboard-nav-items';

interface DashboardSidebarProps {
  user: UserDoc;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onMobileOpen: () => void;
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === '/dashboard';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DashboardSidebar({
  user,
  mobileOpen,
  onMobileClose,
  onMobileOpen,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);

  const storagePercent =
    user.limits.maxStorageBytes > 0
      ? Math.min(100, Math.round((user.storageUsed / user.limits.maxStorageBytes) * 100))
      : 0;

  return (
    <>
      {/* Desktop Collapsible Sidebar (#0D0D10) */}
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[#2A2A30] bg-[#0D0D10] text-white transition-[width] duration-200 md:flex',
          collapsed ? 'w-[78px]' : 'w-[248px]',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#2A2A30] px-4">
          <Link
            href="/dashboard"
            className="rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
            aria-label="CloudNest Dashboard"
          >
            <Logo size="sm" showText={!collapsed} textTone="light" />
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-8 w-8 rounded-[10px] text-[#888888] hover:bg-white/10 hover:text-white"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto p-3" aria-label="Sidebar links">
          {DASHBOARD_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            const linkNode = (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]',
                  collapsed && 'justify-center px-0',
                  active
                    ? 'bg-[#E5142B] text-white shadow-glow-sm'
                    : 'text-[#B5B5BE] hover:bg-white/5 hover:text-white',
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-white' : 'text-[#E5142B]',
                  )}
                  aria-hidden="true"
                />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );

            if (collapsed) {
              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            }

            return linkNode;
          })}
        </nav>

        {!collapsed ? (
          <div className="border-t border-[#2A2A30] p-4">
            <div className="rounded-[12px] border border-[#2A2A30] bg-[#101014] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Cloud Storage</span>
                <span className="font-mono text-[#E5142B]">{storagePercent}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#2A2A30]">
                <div
                  className="h-full rounded-full bg-[#E5142B] transition-all"
                  style={{ width: `${Math.max(4, storagePercent)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#888888]">
                {formatBytes(user.storageUsed)} of {formatBytes(user.limits.maxStorageBytes)}
              </p>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileOpen ? (
          <div
            className="fixed inset-0 z-50 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation drawer"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onMobileClose}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="relative z-10 flex h-full w-72 flex-col border-r border-[#2A2A30] bg-[#0D0D10] text-white"
            >
              <div className="flex h-16 items-center justify-between border-b border-[#2A2A30] px-4">
                <Logo size="sm" subtitle="Workspace" textTone="light" />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={onMobileClose}
                  aria-label="Close menu"
                  className="text-[#888888] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <nav className="flex-1 space-y-1.5 overflow-y-auto p-3">
                {DASHBOARD_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onMobileClose}
                      className={cn(
                        'flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-sm font-semibold transition-all',
                        active
                          ? 'bg-[#E5142B] text-white'
                          : 'text-[#B5B5BE] hover:bg-white/5 hover:text-white',
                      )}
                    >
                      <Icon
                        className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-[#E5142B]')}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2A2A30] bg-[#0B0B0E] px-2 py-1.5 text-white md:hidden"
      >
        <div className="grid grid-cols-5 items-center gap-1">
          {MOBILE_BOTTOM_NAV_HREFS.map((href) => {
            const item = DASHBOARD_NAV_ITEMS.find((entry) => entry.href === href)!;
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[11px] font-semibold transition-colors',
                  active ? 'bg-[#E5142B] text-white' : 'text-[#888888] hover:text-white',
                )}
              >
                <Icon
                  className={cn('h-4 w-4', active ? 'text-white' : 'text-[#E5142B]')}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={onMobileOpen}
            className="flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[11px] font-semibold text-[#888888] transition-colors hover:text-white"
            aria-label="Open full navigation drawer"
          >
            <Menu className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
}
