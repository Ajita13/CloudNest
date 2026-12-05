'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LayoutDashboard, Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { UserAvatarMenu } from '@/components/auth/user-avatar-menu';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';

const navLinks = [
  { label: 'Features', href: '#features' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Docs', href: '/design-system' },
];

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-50 border-b border-[#2A2A30] bg-[#0B0B0E] text-white">
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
          aria-label="CloudNest home"
        >
          <Logo size="sm" textTone="light" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {navLinks.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-[10px] px-3.5 py-2 text-sm font-semibold text-[#B5B5BE] transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <Button asChild variant="default" size="sm">
                <Link href="/dashboard">
                  <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                  Dashboard
                </Link>
              </Button>
              <ThemeToggle onDarkChrome />
              <UserAvatarMenu onDarkChrome />
            </>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild variant="default" size="sm">
                <Link href="/login">Get Started</Link>
              </Button>
              <ThemeToggle onDarkChrome />
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle onDarkChrome />
          {user ? <UserAvatarMenu onDarkChrome /> : null}
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="border-[#2A2A30] bg-[#101014] text-white hover:bg-[#1A1A20]"
          >
            {mobileOpen ? (
              <X className="h-4 w-4 text-[#E5142B]" />
            ) : (
              <Menu className="h-4 w-4 text-[#E5142B]" />
            )}
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            id="mobile-nav-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[#2A2A30] bg-[#0B0B0E] md:hidden"
          >
            <div className="container flex flex-col gap-2 py-4">
              {navLinks.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-[10px] px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/5"
                >
                  {item.label}
                </Link>
              ))}
              {user ? (
                <Button asChild variant="default" className="mt-2">
                  <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                    Go to Dashboard
                  </Link>
                </Button>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#2A2A30] pt-3">
                  <Button
                    asChild
                    variant="outline"
                    className="border-[#2A2A30] bg-[#101014] text-white hover:bg-[#1A1A20]"
                  >
                    <Link href="/login" onClick={() => setMobileOpen(false)}>
                      Sign in
                    </Link>
                  </Button>
                  <Button asChild variant="default">
                    <Link href="/login" onClick={() => setMobileOpen(false)}>
                      Get Started
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
