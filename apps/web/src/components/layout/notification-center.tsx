'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Globe,
  Rocket,
  Shield,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import type { NotificationDoc } from '@/lib/schemas/firestore';
import { formatRelativeTime } from '@/lib/utils/format';

function NotificationIcon({ type }: { type: NotificationDoc['type'] }) {
  if (type === 'deploy_live') {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />;
  }
  if (type === 'deploy_failed') {
    return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />;
  }
  if (type === 'domain_verified') {
    return <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />;
  }
  if (type === 'billing') {
    return <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />;
  }
  if (type === 'security') {
    return <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />;
  }
  return <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />;
}

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [marking, setMarking] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications?: NotificationDoc[];
        unreadCount?: number;
      };
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Non-blocking background poll
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  const markRead = async (notificationId?: string) => {
    setMarking(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notificationId ? { notificationId } : {}),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications?: NotificationDoc[];
          unreadCount?: number;
        };
        setNotifications(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      }
    } finally {
      setMarking(false);
    }
  };

  return (
    <Dropdown
      onOpenChange={(open) => {
        if (open) void loadNotifications();
      }}
    >
      <DropdownTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`View notifications (${unreadCount} unread)`}
          className="relative border-[#2A2A30] bg-[#101014] text-white hover:bg-[#1A1A20]"
        >
          <Bell className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[#E5142B] ring-2 ring-[#0B0B0E]"
            />
          )}
        </Button>
      </DropdownTrigger>

      <DropdownContent align="end" className="w-80 p-2">
        <div className="flex items-center justify-between px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">Notifications</span>
            {unreadCount > 0 && <Badge variant="default">{unreadCount} new</Badge>}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              disabled={marking}
              onClick={() => void markRead()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline disabled:opacity-50"
            >
              <CheckCheck className="h-3 w-3" />
              Mark all read
            </button>
          )}
        </div>

        <DropdownSeparator />

        <div className="max-h-72 space-y-1 overflow-y-auto py-1">
          {notifications.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              Deploy a site or verify a custom domain to see live notifications here.
            </div>
          ) : (
            notifications.slice(0, 8).map((item) => (
              <DropdownItem
                key={item.id}
                asChild
                onSelect={() => {
                  if (!item.read) void markRead(item.id);
                }}
                className={`items-start gap-2.5 rounded-xl py-2.5 ${
                  item.read ? 'opacity-75' : 'bg-primary/5'
                }`}
              >
                <Link href={item.href || '/dashboard/settings?tab=notifications'}>
                  <NotificationIcon type={item.type} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-foreground">{item.title}</p>
                      {!item.read && (
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5142B]" />
                      )}
                    </div>
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">{item.message}</p>
                    <p className="text-[10px] text-muted-foreground/80">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </Link>
              </DropdownItem>
            ))
          )}
        </div>

        <DropdownSeparator />
        <DropdownItem asChild className="justify-center text-xs font-medium text-primary">
          <Link href="/dashboard/settings?tab=notifications">Open Notification Center</Link>
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
