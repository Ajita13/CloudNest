'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, Rocket } from 'lucide-react';
import { DeploymentsHistoryList } from '@/components/deployments/deployments-history-list';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';

export default function DashboardDeploymentsPage() {
  const router = useRouter();
  const [deployments, setDeployments] = useState<EnrichedDeployment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDeployments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/deployments', { cache: 'no-store' });
      const data = (await res.json()) as {
        deployments?: EnrichedDeployment[];
        error?: string;
      };
      if (!res.ok || !data.deployments) {
        throw new Error(data.error ?? `Failed to load deployments (${res.status})`);
      }
      setDeployments(data.deployments);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load deployments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeployments();
  }, [loadDeployments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Deployments
            </h1>
            <Badge variant="outline">{deployments.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time build logs, immutable snapshots, and one-click version rollbacks.
          </p>
        </div>

        <Button type="button" variant="glass" size="sm" onClick={() => void loadDeployments()}>
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {loading ? (
        <PageSkeleton cards={3} label="Loading deployments" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadDeployments()} />
      ) : (
        <DeploymentsHistoryList
          deployments={deployments}
          onRolledBack={() => void loadDeployments()}
          onRedeployed={(created) => router.push(`/dashboard/deployments/${created.id}`)}
          onDeleted={(deletedId) =>
            setDeployments((prev) => prev.filter((d) => d.id !== deletedId))
          }
        />
      )}

      {!loading && !error && deployments.length > 0 ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Rocket className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
          Snapshots are stored under <code>sites/&lt;slug&gt;/v&lt;n&gt;/</code> in Firebase
          Storage.
        </p>
      ) : null}
    </div>
  );
}
