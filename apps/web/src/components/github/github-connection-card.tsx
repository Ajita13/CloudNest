'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, GitBranch, Unplug } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { GitHubConnectionStatus } from '@/lib/github/client';

export function GitHubConnectionCard({ nextPath = '/dashboard/settings' }: { nextPath?: string }) {
  const toast = useToast();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<GitHubConnectionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/github/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as GitHubConnectionStatus;
        setStatus(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const ghState = searchParams.get('github');
    const ghError = searchParams.get('github_error');
    if (ghState === 'connected') {
      toast.success('GitHub account connected!');
    } else if (ghError) {
      toast.error(
        ghError === 'oauth_not_configured'
          ? 'Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.local to connect GitHub.'
          : `GitHub OAuth error: ${ghError}`,
      );
    }
  }, [searchParams, toast]);

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch('/api/github/status', { method: 'DELETE' });
      if (!res.ok) throw new Error('Disconnect failed.');
      toast.info('Disconnected GitHub account.');
      await loadStatus();
    } catch {
      toast.error('Unable to disconnect GitHub.');
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            GitHub Integration
          </CardTitle>
          {loading ? (
            <Skeleton className="h-6 w-24 rounded-full" />
          ) : status?.connected ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Connected
            </Badge>
          ) : (
            <Badge variant="secondary">Not Connected</Badge>
          )}
        </div>
        <CardDescription>
          Connect your GitHub account via OAuth to browse repositories and enable auto-deploy on
          push.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <Skeleton className="h-12 w-full" />
        ) : status?.connected ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/40 p-4">
            <div className="flex items-center gap-3">
              {status.avatarUrl ? (
                <img
                  src={status.avatarUrl}
                  alt={status.login ?? 'GitHub avatar'}
                  className="h-10 w-10 rounded-xl object-cover ring-1 ring-white/20"
                />
              ) : null}
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {status.name || status.login}
                </p>
                <p className="font-mono text-xs text-muted-foreground">@{status.login}</p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={disconnecting}
              onClick={() => void handleDisconnect()}
            >
              <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
              Disconnect
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {status && !status.oauthConfigured ? (
              <div className="flex items-start gap-2.5 rounded-[12px] border border-[#E5142B]/30 bg-[#E5142B]/10 p-3 text-xs text-foreground">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]"
                  aria-hidden="true"
                />
                <span>
                  Set <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in{' '}
                  <code>apps/web/.env.local</code> to enable OAuth sign-in. Public repos can still
                  be imported by owner/repo.
                </span>
              </div>
            ) : null}

            <Button asChild variant="gradient" size="sm">
              <a href={`/api/github/connect?next=${encodeURIComponent(nextPath)}`}>
                <GitBranch className="h-4 w-4" aria-hidden="true" />
                Connect GitHub Account
              </a>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
