'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Copy,
  CreditCard,
  Download,
  KeyRound,
  Laptop,
  LogOut,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { GitHubConnectionCard } from '@/components/github/github-connection-card';
import { applyAccentColorCssVars } from '@/components/layout/appearance-sync';
import { BillingPanel } from '@/components/settings/billing-panel';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { ACCENT_COLOR_PRESETS } from '@/lib/constants/plans';
import type { PublicApiKey, SecurityOverview } from '@/lib/firebase/account';
import type {
  ActivityLogDoc,
  ApiKeyDoc,
  NotificationDoc,
  NotificationPreferences,
  UserDoc,
} from '@/lib/schemas/firestore';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatRelativeTime } from '@/lib/utils/format';

type SettingsTab = 'profile' | 'appearance' | 'security' | 'api-keys' | 'notifications' | 'billing';

const VALID_TABS = new Set<SettingsTab>([
  'profile',
  'appearance',
  'security',
  'api-keys',
  'notifications',
  'billing',
]);

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const { user, refreshUser, signOut, changePassword, sendPasswordReset, actionLoading } =
    useAuth();

  const rawTab = searchParams.get('tab') as SettingsTab | null;
  const activeTab: SettingsTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'profile';

  const handleTabChange = (nextTab: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', nextTab);
    router.replace(`/dashboard/settings?${params.toString()}`, { scroll: false });
  };

  // Profile state
  const [nameInput, setNameInput] = useState(user?.name ?? '');
  const [photoInput, setPhotoInput] = useState(user?.photoURL ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Appearance state
  const [accentColor, setAccentColor] = useState<UserDoc['accentColor']>(
    user?.accentColor ?? 'blue',
  );
  const [savingAppearance, setSavingAppearance] = useState(false);

  // Security & Activity state
  const [security, setSecurity] = useState<SecurityOverview | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogDoc[]>([]);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityTypeFilter, setActivityTypeFilter] = useState<string>('all');
  const [activityPage, setActivityPage] = useState(1);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // API Keys state
  const [apiKeys, setApiKeys] = useState<PublicApiKey[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [keysPage, setKeysPage] = useState(1);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScope, setNewKeyScope] = useState<ApiKeyDoc['scope']>('deploy');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);

  // Notifications state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    user?.notifications ?? {
      deploySuccess: true,
      deployFailed: true,
      domainVerified: true,
      weeklyDigest: false,
    },
  );
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [notifPage, setNotifPage] = useState(1);
  const [clearingNotifs, setClearingNotifs] = useState(false);
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);

  useEffect(() => {
    if (!user) return;
    setNameInput(user.name);
    setPhotoInput(user.photoURL ?? '');
    setAccentColor(user.accentColor ?? 'blue');
    if (user.notifications) {
      setNotifPrefs(user.notifications);
    }
  }, [user]);

  const loadSecurityAndActivity = useCallback(async () => {
    setLoadingSecurity(true);
    setSecurityError(null);
    try {
      const [secRes, actRes] = await Promise.all([
        fetch('/api/settings/security', { cache: 'no-store' }),
        fetch('/api/activity', { cache: 'no-store' }),
      ]);
      if (!secRes.ok) {
        const errJson = (await secRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `Unable to load security overview (${secRes.status})`);
      }
      if (!actRes.ok) {
        const errJson = (await actRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? `Unable to load audit activity (${actRes.status})`);
      }
      const secData = (await secRes.json()) as { security?: SecurityOverview };
      const actData = (await actRes.json()) as { logs?: ActivityLogDoc[] };
      if (secData.security) setSecurity(secData.security);
      setActivityLogs(actData.logs ?? []);
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : 'Unable to load security & activity.');
    } finally {
      setLoadingSecurity(false);
    }
  }, []);

  const loadApiKeys = useCallback(async () => {
    setLoadingKeys(true);
    setKeysError(null);
    try {
      const res = await fetch('/api/settings/api-keys', { cache: 'no-store' });
      const data = (await res.json()) as { keys?: PublicApiKey[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `Unable to load API keys (${res.status})`);
      }
      setApiKeys(data.keys ?? []);
    } catch (err) {
      setKeysError(err instanceof Error ? err.message : 'Unable to load personal API keys.');
    } finally {
      setLoadingKeys(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoadingNotifications(true);
    setNotificationsError(null);
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      const data = (await res.json()) as { notifications?: NotificationDoc[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `Unable to load notifications (${res.status})`);
      }
      setNotifications(data.notifications ?? []);
    } catch (err) {
      setNotificationsError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoadingNotifications(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSecurityAndActivity();
    } else if (activeTab === 'api-keys') {
      void loadApiKeys();
    } else if (activeTab === 'notifications') {
      void Promise.all([loadNotifications(), loadSecurityAndActivity()]);
    }
  }, [activeTab, loadApiKeys, loadNotifications, loadSecurityAndActivity]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.trim(),
          photoURL: photoInput.trim() || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to save profile.');
      await refreshUser();
      toast.success('Profile updated in Firestore.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAppearance = async (
    nextTheme: UserDoc['defaultTheme'],
    nextAccent: UserDoc['accentColor'],
  ) => {
    setTheme(nextTheme);
    setAccentColor(nextAccent);
    applyAccentColorCssVars(nextAccent);
    setSavingAppearance(true);
    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultTheme: nextTheme,
          accentColor: nextAccent,
        }),
      });
      if (!res.ok) throw new Error('Failed to save appearance preferences.');
      await refreshUser();
      toast.success('Appearance preferences saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save appearance.');
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleRevokeSessions = async () => {
    setRevokingSessions(true);
    try {
      const res = await fetch('/api/settings/security', { method: 'POST' });
      const data = (await res.json()) as { security?: SecurityOverview; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to revoke sessions.');
      if (data.security) setSecurity(data.security);
      toast.success('All other Firebase refresh tokens revoked.');
      void loadSecurityAndActivity();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to revoke sessions.');
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmPhrase: deleteConfirmText }),
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !data.deleted) {
        throw new Error(data.error ?? 'Account deletion failed.');
      }
      toast.success('Your CloudNest account has been permanently deleted.');
      setDeleteDialogOpen(false);
      router.push('/');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      toast.error('Enter a label for the personal token.');
      return;
    }
    setCreatingKey(true);
    try {
      const res = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName.trim(), scope: newKeyScope }),
      });
      const data = (await res.json()) as {
        key?: PublicApiKey;
        plaintextToken?: string;
        error?: string;
      };
      if (!res.ok || !data.key || !data.plaintextToken) {
        throw new Error(data.error ?? 'Unable to generate token.');
      }
      setApiKeys((prev) => [data.key!, ...prev]);
      setRevealedToken(data.plaintextToken);
      setNewKeyName('');
      toast.success('Personal API token generated. Copy it now!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create token.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    setRevokingKeyId(keyId);
    try {
      const res = await fetch(`/api/settings/api-keys/${encodeURIComponent(keyId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Unable to revoke API key.');
      setApiKeys((prev) => prev.filter((k) => k.id !== keyId));
      toast.success('API token revoked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Revocation failed.');
    } finally {
      setRevokingKeyId(null);
    }
  };

  const handleToggleNotifPref = async (key: keyof NotificationPreferences) => {
    const nextPrefs = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(nextPrefs);
    setSavingNotifPrefs(true);
    try {
      const res = await fetch('/api/settings/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: nextPrefs }),
      });
      if (!res.ok) throw new Error('Failed to save notification preference.');
      await refreshUser();
      toast.success('Notification preference updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save setting.');
    } finally {
      setSavingNotifPrefs(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { notifications?: NotificationDoc[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Failed to mark notifications read.');
      setNotifications(data.notifications ?? []);
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to mark notifications read.');
    }
  };

  const handleClearReadNotifications = async () => {
    setClearingNotifs(true);
    try {
      const res = await fetch('/api/notifications', { method: 'DELETE' });
      const data = (await res.json()) as {
        notifications?: NotificationDoc[];
        deleted?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'Failed to clear notifications.');
      setNotifications(data.notifications ?? []);
      setNotifPage(1);
      toast.success(
        data.deleted
          ? `Cleared ${data.deleted} read notification${data.deleted === 1 ? '' : 's'}.`
          : 'No read notifications to clear.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to clear notifications.');
    } finally {
      setClearingNotifs(false);
    }
  };

  const filteredActivity = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return activityLogs.filter((entry) => {
      if (activityTypeFilter !== 'all' && entry.resourceType !== activityTypeFilter) return false;
      if (!q) return true;
      return (
        entry.resourceName.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q)
      );
    });
  }, [activityLogs, activitySearch, activityTypeFilter]);

  useEffect(() => {
    setActivityPage(1);
  }, [activitySearch, activityTypeFilter]);

  const SETTINGS_PAGE_SIZE = 8;
  const activityPageItems = filteredActivity.slice(
    (activityPage - 1) * SETTINGS_PAGE_SIZE,
    activityPage * SETTINGS_PAGE_SIZE,
  );
  const apiKeyPageItems = apiKeys.slice(
    (keysPage - 1) * SETTINGS_PAGE_SIZE,
    keysPage * SETTINGS_PAGE_SIZE,
  );
  const notifPageItems = notifications.slice(
    (notifPage - 1) * SETTINGS_PAGE_SIZE,
    notifPage * SETTINGS_PAGE_SIZE,
  );

  const copyText = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied to clipboard.`);
  };

  const currentThemeMode: UserDoc['defaultTheme'] =
    theme === 'light' ? 'light' : theme === 'system' ? 'system' : 'dark';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Manage your profile, theme, security sessions, API tokens, notifications, and billing
            plan.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.dispatchEvent(new Event('cloudnest:open-tour'))}
        >
          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" />
          Replay Welcome Tour
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-2xl p-1.5">
          <TabsTrigger value="profile" className="gap-1.5">
            <User className="h-3.5 w-3.5" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="appearance" className="gap-1.5">
            <Palette className="h-3.5 w-3.5" />
            Appearance
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Security
          </TabsTrigger>
          <TabsTrigger value="api-keys" className="gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            API Keys
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="billing" className="gap-1.5">
            <CreditCard className="h-3.5 w-3.5" />
            Billing
          </TabsTrigger>
        </TabsList>

        {/* PROFILE TAB */}
        <TabsContent value="profile" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Personal Profile</CardTitle>
              <CardDescription>
                Update your public display name and avatar stored in Firestore{' '}
                <code>users/{user?.uid}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
                <div className="flex items-center gap-4">
                  {photoInput ? (
                    <Image
                      src={photoInput}
                      alt={nameInput || 'Avatar preview'}
                      width={64}
                      height={64}
                      unoptimized
                      className="h-16 w-16 rounded-[14px] object-cover ring-2 ring-[#E5142B]/40"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="brand-gradient flex h-16 w-16 items-center justify-center rounded-[14px] text-lg font-bold text-white">
                      {(nameInput || 'CN').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">{user?.email}</p>
                    <p className="mt-0.5">
                      Active plan:{' '}
                      <span className="capitalize font-semibold">{user?.plan ?? 'free'}</span>
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Display Name"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    required
                  />
                  <Input
                    label="Avatar Photo URL"
                    type="url"
                    placeholder="https://..."
                    value={photoInput}
                    onChange={(e) => setPhotoInput(e.target.value)}
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" loading={savingProfile}>
                    Save Profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <GitHubConnectionCard />
          </Suspense>
        </TabsContent>

        {/* APPEARANCE TAB */}
        <TabsContent value="appearance" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Theme Mode</CardTitle>
              <CardDescription>
                Choose dark navy, clean light mode, or follow your OS system preference.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  { id: 'dark', label: 'Midnight Navy', icon: Moon },
                  { id: 'light', label: 'Daylight Crisp', icon: Sun },
                  { id: 'system', label: 'System Auto', icon: Laptop },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const selected = currentThemeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={savingAppearance}
                    onClick={() => void handleSaveAppearance(mode.id, accentColor)}
                    className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? 'border-primary bg-primary/10 shadow-glow-sm'
                        : 'border-border bg-background/40 hover:border-primary/40'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${selected ? 'text-primary' : 'text-muted-foreground'}`}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{mode.label}</p>
                      <p className="text-xs text-muted-foreground capitalize">{mode.id} mode</p>
                    </div>
                    {selected && <Check className="h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Accent Color</CardTitle>
              <CardDescription>
                Customize primary buttons, active rings, and highlights across your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-5">
              {(
                Object.entries(ACCENT_COLOR_PRESETS) as [
                  UserDoc['accentColor'],
                  (typeof ACCENT_COLOR_PRESETS)['blue'],
                ][]
              ).map(([key, preset]) => {
                const selected = accentColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={savingAppearance}
                    onClick={() => void handleSaveAppearance(currentThemeMode, key)}
                    className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-primary bg-primary/10 shadow-glow-sm'
                        : 'border-border bg-background/40 hover:border-primary/40'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: preset.swatch }}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="text-xs font-semibold">{preset.label}</span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* SECURITY TAB */}
        <TabsContent value="security" className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Active Sessions & Providers</CardTitle>
                <CardDescription>
                  Manage httpOnly cookie sessions and revoke Firebase refresh tokens across devices.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadSecurityAndActivity()}
                disabled={loadingSecurity}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingSecurity ? 'animate-spin' : ''}`} />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-background/40 p-3.5">
                  <p className="text-xs text-muted-foreground">Signed-in Identity</p>
                  <p className="mt-1 truncate text-sm font-medium">
                    {security?.email || user?.email}
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/40 p-3.5">
                  <p className="text-xs text-muted-foreground">Auth Providers</p>
                  <p className="mt-1 text-sm font-medium">
                    {(security?.providers ?? ['google.com']).join(', ')}
                  </p>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/40 p-3.5">
                  <p className="text-xs text-muted-foreground">Last Sign-in</p>
                  <p className="mt-1 text-sm font-medium">
                    {security?.lastSignInAt
                      ? formatRelativeTime(security.lastSignInAt)
                      : 'Active now'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  loading={revokingSessions}
                  onClick={() => void handleRevokeSessions()}
                >
                  Revoke All Other Sessions
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  loading={actionLoading}
                  onClick={() => void signOut()}
                >
                  <LogOut className="mr-1.5 h-4 w-4" />
                  Sign out of this browser
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Password Management</CardTitle>
              <CardDescription>
                {security?.providers?.includes('password')
                  ? 'Re-authenticate with your current password to set a new Firebase Auth password.'
                  : 'Your account currently uses an OAuth provider. Send a password setup link to enable email/password login.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {security?.providers?.includes('password') ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newPassword.length < 6) {
                      toast.error('New password must be at least 6 characters.');
                      return;
                    }
                    if (newPassword !== confirmPassword) {
                      toast.error('New password and confirmation do not match.');
                      return;
                    }
                    setChangingPassword(true);
                    void changePassword(currentPassword, newPassword).then((ok) => {
                      setChangingPassword(false);
                      if (ok) {
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                      }
                    });
                  }}
                  className="grid gap-4 sm:grid-cols-3"
                >
                  <Input
                    label="Current Password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="New Password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="Confirm Password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <div className="sm:col-span-3 flex justify-end">
                    <Button
                      type="submit"
                      variant="default"
                      loading={changingPassword}
                      disabled={!currentPassword || newPassword.length < 6 || !confirmPassword}
                    >
                      Update Password
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-background/60 p-4 text-xs text-muted-foreground">
                  <span>
                    Signed in via{' '}
                    <strong className="text-foreground">
                      {(security?.providers ?? ['google.com']).join(', ')}
                    </strong>
                    . Send a password reset link to{' '}
                    <strong className="text-foreground">{user?.email}</strong> to add password
                    credentials.
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={actionLoading}
                    disabled={!user?.email}
                    onClick={() => {
                      if (user?.email) void sendPasswordReset(user.email);
                    }}
                  >
                    Send Password Setup Email
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    Recent Activity Log
                  </CardTitle>
                  <CardDescription>
                    Audit trail of deployments, API tokens, plan upgrades, and account actions.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{filteredActivity.length} events</Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={filteredActivity.length === 0}
                    onClick={() => {
                      downloadCsvFile(
                        'cloudnest-audit-activity',
                        ['Timestamp', 'Resource Type', 'Resource', 'Action', 'Details'],
                        filteredActivity.map((entry) => [
                          entry.createdAt,
                          entry.resourceType,
                          entry.resourceName,
                          entry.action,
                          entry.details,
                        ]),
                      );
                      toast.success(`Exported ${filteredActivity.length} audit events to CSV.`);
                    }}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2 pt-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                    placeholder="Filter events by project, action, or details..."
                    className="pl-9"
                    aria-label="Filter activity log"
                  />
                </div>
                <select
                  aria-label="Filter activity resource type"
                  value={activityTypeFilter}
                  onChange={(e) => setActivityTypeFilter(e.target.value)}
                  className="h-10 rounded-[10px] border border-border bg-background/70 px-3 text-sm text-foreground"
                >
                  <option value="all">All resources</option>
                  <option value="project">Projects</option>
                  <option value="deployment">Deployments</option>
                  <option value="domain">Domains</option>
                  <option value="api_key">API Keys</option>
                  <option value="billing">Billing</option>
                  <option value="account">Account</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {securityError ? (
                <ErrorState
                  message={securityError}
                  onRetry={() => void loadSecurityAndActivity()}
                />
              ) : loadingSecurity ? (
                <Skeleton className="h-32 w-full" />
              ) : filteredActivity.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {activityLogs.length === 0
                    ? 'No account activity recorded yet. Deploy a site or generate a token to populate this audit trail.'
                    : 'No audit events match your current search filters.'}
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-border/60">
                    {activityPageItems.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-start justify-between gap-4 py-3 text-sm"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-[11px] capitalize">
                              {entry.resourceType.replace('_', ' ')}
                            </Badge>
                            <span className="font-medium text-foreground">
                              {entry.resourceName}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <code className="text-[11px] text-primary">{entry.action}</code>
                            {entry.details ? ` — ${entry.details}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatRelativeTime(entry.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <PaginationControls
                    page={activityPage}
                    pageSize={SETTINGS_PAGE_SIZE}
                    totalItems={filteredActivity.length}
                    onPageChange={setActivityPage}
                    itemLabel="events"
                  />
                </>
              )}
            </CardContent>
          </Card>

          <Card className="border-[#E5142B]/40 bg-[#E5142B]/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-[#E5142B]">
                <AlertTriangle className="h-5 w-5" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Permanently delete your CloudNest account, projects, deployments, storage files,
                domains, and tokens.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteDialogOpen(true);
                }}
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                Delete Account
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* API KEYS TAB */}
        <TabsContent value="api-keys" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Generate Personal API Token</CardTitle>
              <CardDescription>
                Tokens authenticate CI/CD scripts against CloudNest. Only SHA-256 hashes are stored
                in Firestore.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => void handleCreateApiKey(e)}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <Input
                    label="Token Label"
                    placeholder="e.g. GitHub Actions CI"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="api-key-scope"
                    className="block text-xs font-medium text-foreground"
                  >
                    Scope
                  </label>
                  <select
                    id="api-key-scope"
                    value={newKeyScope}
                    onChange={(e) => setNewKeyScope(e.target.value as ApiKeyDoc['scope'])}
                    className="h-10 rounded-xl border border-border bg-background/60 px-3 text-sm text-foreground"
                  >
                    <option value="read">read</option>
                    <option value="deploy">deploy</option>
                    <option value="full">full</option>
                  </select>
                </div>
                <Button type="submit" loading={creatingKey}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Generate Token
                </Button>
              </form>

              {revealedToken && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                  <p className="text-xs font-semibold text-emerald-300">
                    Copy this token now — it will never be shown again:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded-[10px] bg-[#08080A] px-3 py-2 font-mono text-xs text-emerald-300">
                      {revealedToken}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void copyText(revealedToken, 'API token')}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Active API Tokens</CardTitle>
              <CardDescription>Revoke any token immediately if compromised.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {keysError ? (
                <ErrorState message={keysError} onRetry={() => void loadApiKeys()} />
              ) : loadingKeys ? (
                <Skeleton className="h-24 w-full" />
              ) : apiKeys.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No personal API keys created yet.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-border/60">
                    {apiKeyPageItems.map((keyItem) => (
                      <li key={keyItem.id} className="flex items-center justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{keyItem.name}</span>
                            <Badge variant="outline" className="text-[11px]">
                              {keyItem.scope}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <code className="font-mono">{keyItem.prefix}</code> • Created{' '}
                            {formatRelativeTime(keyItem.createdAt)}
                            {keyItem.lastUsedAt
                              ? ` • Last used ${formatRelativeTime(keyItem.lastUsedAt)}`
                              : ''}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          loading={revokingKeyId === keyItem.id}
                          onClick={() => void handleRevokeApiKey(keyItem.id)}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Revoke
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <PaginationControls
                    page={keysPage}
                    pageSize={SETTINGS_PAGE_SIZE}
                    totalItems={apiKeys.length}
                    onPageChange={setKeysPage}
                    itemLabel="API keys"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* NOTIFICATIONS TAB */}
        <TabsContent value="notifications" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>
                Choose which CloudNest events generate alerts in your Notification Center.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(
                [
                  {
                    key: 'deploySuccess',
                    title: 'Deployment Succeeded',
                    desc: 'Alert me whenever a site version goes live at /s/<slug>.',
                  },
                  {
                    key: 'deployFailed',
                    title: 'Deployment Failed',
                    desc: 'Alert me immediately if a build or upload fails.',
                  },
                  {
                    key: 'domainVerified',
                    title: 'Custom Domain Verified',
                    desc: 'Notify when DNS TXT verification and SSL status activate.',
                  },
                  {
                    key: 'weeklyDigest',
                    title: 'Weekly Analytics Digest',
                    desc: 'Receive a summary of unique visitors and top pages.',
                  },
                ] as const
              ).map((pref) => {
                const enabled = notifPrefs[pref.key];
                return (
                  <div
                    key={pref.key}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/40 p-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">{pref.title}</p>
                      <p className="text-xs text-muted-foreground">{pref.desc}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={enabled ? 'default' : 'outline'}
                      disabled={savingNotifPrefs}
                      onClick={() => void handleToggleNotifPref(pref.key)}
                    >
                      {enabled ? 'Enabled' : 'Muted'}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Notification Center History</CardTitle>
                <CardDescription>
                  Recent deploy, domain, security, and billing alerts.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={notifications.length === 0}
                  onClick={() => void handleMarkAllRead()}
                >
                  <CheckCheck className="mr-1.5 h-3.5 w-3.5" />
                  Mark all read
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={clearingNotifs}
                  disabled={!notifications.some((n) => n.read)}
                  onClick={() => void handleClearReadNotifications()}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Clear read
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {notificationsError ? (
                <ErrorState message={notificationsError} onRetry={() => void loadNotifications()} />
              ) : loadingNotifications ? (
                <Skeleton className="h-28 w-full" />
              ) : notifications.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No notifications recorded yet.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-border/60">
                    {notifPageItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-4 py-3 text-sm"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{item.title}</span>
                            {!item.read && <Badge variant="default">Unread</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{item.message}</p>
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <PaginationControls
                    page={notifPage}
                    pageSize={SETTINGS_PAGE_SIZE}
                    totalItems={notifications.length}
                    onPageChange={setNotifPage}
                    itemLabel="notifications"
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* BILLING TAB */}
        <TabsContent value="billing">
          <BillingPanel />
        </TabsContent>
      </Tabs>

      {/* Delete Account Confirmation Modal */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md border-[#E5142B]/35">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#E5142B]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              Delete Account Permanently
            </DialogTitle>
            <DialogDescription>
              This action cannot be undone. All sites, storage files, domains, deployments, and API
              keys will be erased. Type{' '}
              <code className="font-mono font-bold text-foreground">DELETE</code> to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              label="Confirmation Phrase"
              placeholder="Type DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteConfirmText !== 'DELETE'}
                loading={deletingAccount}
                onClick={() => void handleDeleteAccount()}
              >
                <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Permanently Delete
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function SettingsClient() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <SettingsContent />
    </Suspense>
  );
}
