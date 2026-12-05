'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, LayoutDashboard, LogOut, Settings, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { useAuth } from '@/hooks/use-auth';
import type { UserDoc } from '@/lib/schemas/firestore';

interface UserAvatarMenuProps {
  initialUser?: UserDoc | null;
  onDarkChrome?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'CN';
}

/** Accessible user avatar dropdown in the app header with profile, settings, and sign out. */
export function UserAvatarMenu({ initialUser, onDarkChrome = false }: UserAvatarMenuProps) {
  const { user, signOut, actionLoading } = useAuth();
  const activeUser = user ?? initialUser ?? null;

  if (!activeUser) {
    return null;
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label="Open account menu"
          className={`inline-flex items-center gap-2.5 rounded-[10px] border px-2.5 py-1.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B] ${
            onDarkChrome
              ? 'border-[#2A2A30] bg-[#101014] text-white hover:border-[#E5142B]/50'
              : 'border-border bg-card text-foreground hover:border-[#E5142B]/50'
          }`}
        >
          {activeUser.photoURL ? (
            <Image
              src={activeUser.photoURL}
              alt={activeUser.name}
              width={28}
              height={28}
              unoptimized
              className="h-7 w-7 rounded-[8px] object-cover ring-1 ring-white/20"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#E5142B] text-xs font-bold text-white">
              {getInitials(activeUser.name)}
            </span>
          )}
          <span
            className={`hidden max-w-[130px] truncate text-xs font-semibold sm:inline ${
              onDarkChrome ? 'text-white' : 'text-foreground'
            }`}
          >
            {activeUser.name}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-[#888888]" aria-hidden="true" />
        </button>
      </DropdownTrigger>

      <DropdownContent align="end" className="w-60 p-2">
        <div className="px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-foreground">{activeUser.name}</p>
            <Badge variant="default" className="capitalize">
              {activeUser.plan}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{activeUser.email}</p>
        </div>

        <DropdownSeparator />

        <DropdownItem asChild>
          <Link href="/dashboard">
            <LayoutDashboard className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Dashboard
          </Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/dashboard/profile">
            <User className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Profile
          </Link>
        </DropdownItem>
        <DropdownItem asChild>
          <Link href="/dashboard/settings">
            <Settings className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Settings
          </Link>
        </DropdownItem>

        <DropdownSeparator />

        <DropdownItem
          disabled={actionLoading}
          onSelect={() => void signOut()}
          className="font-semibold text-[#E5142B] focus:bg-[#E5142B]/10 focus:text-[#E5142B]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {actionLoading ? 'Signing out...' : 'Sign out'}
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
