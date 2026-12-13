'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import confetti from 'canvas-confetti';
import { doc, onSnapshot } from 'firebase/firestore';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Rocket,
  Share2,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { AiDeploymentDiagnosis } from '@/lib/ai/gemini-deploy-assistant';
import { getFirebaseClientDb } from '@/lib/firebase/client';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import type { BuildJobState, DeploymentDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

const STEPS: Array<{ key: BuildJobState; label: string }> = [
  { key: 'QUEUED', label: 'QUEUED' },
  { key: 'PROCESSING', label: 'PROCESSING' },
  { key: 'BUILDING', label: 'BUILDING' },
  { key: 'VALIDATING', label: 'VALIDATING' },
  { key: 'DEPLOYING', label: 'DEPLOYING' },
  { key: 'PUBLISHED', label: 'PUBLISHED' },
];

function resolveEffectiveJobState(
  deployment: Pick<DeploymentDoc, 'status' | 'jobState'>,
): BuildJobState {
  if (deployment.jobState) return deployment.jobState;
  if (deployment.status === 'queued') return 'QUEUED';
  if (deployment.status === 'building') return 'BUILDING';
  if (deployment.status === 'uploading') return 'DEPLOYING';
  if (
    deployment.status === 'live' ||
    deployment.status === 'ready' ||
    deployment.status === 'superseded'
  ) {
    return 'PUBLISHED';
  }
  if (deployment.status === 'cancelled') return 'CANCELLED';
  return 'FAILED';
}

function stepProgress(jobState: BuildJobState): number {
  if (jobState === 'QUEUED') return 14;
  if (jobState === 'PROCESSING') return 30;
  if (jobState === 'BUILDING') return 50;
  if (jobState === 'VALIDATING') return 70;
  if (jobState === 'DEPLOYING') return 88;
  return 100;
}

function stepOrder(jobState: BuildJobState): number {
  if (jobState === 'QUEUED') return 0;
  if (jobState === 'PROCESSING') return 1;
  if (jobState === 'BUILDING') return 2;
  if (jobState === 'VALIDATING') return 3;
  if (jobState === 'DEPLOYING') return 4;
  if (jobState === 'PUBLISHED') return 5;
  return -1;
}

export function LiveDeploymentMonitor({
  deploymentId,
  initialDeployment,
}: {
  deploymentId: string;
  initialDeployment?: EnrichedDeployment | null;
}) {
  const toast = useToast();
  const [deployment, setDeployment] = useState<EnrichedDeployment | null>(
    initialDeployment ?? null,
  );
  const [loading, setLoading] = useState(!initialDeployment);
  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [redeploying, setRedeploying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    model: string;
    diagnosis: AiDeploymentDiagnosis;
  } | null>(null);

  const confettiFiredRef = useRef(false);

  // Initial fetch + API polling fallback while in progress
  useEffect(() => {
    let active = true;

    const fetchLatest = async () => {
      try {
        const res = await fetch(`/api/deployments/${deploymentId}`, { cache: 'no-store' });
        const data = (await res.json()) as {
          deployment?: EnrichedDeployment;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.deployment) {
          throw new Error(data.error ?? `Failed to load deployment (${res.status})`);
        }
        setDeployment(data.deployment);
        setError(null);
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load deployment.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (!initialDeployment) {
      void fetchLatest();
    }

    // Firestore real-time listener on deployments/{id}
    const db = getFirebaseClientDb();
    let unsubscribe = () => {};
    if (db) {
      unsubscribe = onSnapshot(
        doc(db, 'deployments', deploymentId),
        (snap) => {
          if (!snap.exists() || !active) return;
          const liveData = snap.data() as DeploymentDoc;
          setDeployment((prev) =>
            prev
              ? { ...prev, ...liveData }
              : {
                  ...liveData,
                  projectName: 'CloudNest Site',
                  projectSlug: liveData.projectId,
                  liveUrl: `/s/${liveData.projectId}`,
                },
          );
          setLoading(false);
        },
        () => {
          // Listener falls back cleanly to API polling below if rules/auth aren't hydrated
        },
      );
    }

    const pollInterval = setInterval(() => {
      setDeployment((current) => {
        if (
          current &&
          (current.status === 'queued' ||
            current.status === 'building' ||
            current.status === 'uploading')
        ) {
          void fetchLatest();
        }
        return current;
      });
    }, 1800);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(pollInterval);
    };
  }, [deploymentId, initialDeployment]);

  const isSuccess =
    deployment?.status === 'live' ||
    deployment?.status === 'ready' ||
    deployment?.status === 'superseded';

  const fullLiveUrl = useMemo(() => {
    if (!deployment) return '';
    if (deployment.liveUrl.startsWith('http://') || deployment.liveUrl.startsWith('https://')) {
      return deployment.liveUrl;
    }
    if (typeof window !== 'undefined') {
      return `${window.location.origin}${deployment.liveUrl}`;
    }
    return deployment.liveUrl;
  }, [deployment]);

  // Trigger confetti + generate QR code once deployment goes live
  useEffect(() => {
    if (!isSuccess || !fullLiveUrl) return;

    if (!confettiFiredRef.current && deployment?.status === 'live') {
      confettiFiredRef.current = true;
      try {
        void confetti({
          particleCount: 85,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch {
        // Ignore confetti errors in headless environments
      }
    }

    void QRCode.toDataURL(fullLiveUrl, {
      width: 180,
      margin: 2,
      color: { dark: '#0B0B0E', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => undefined);
  }, [isSuccess, fullLiveUrl, deployment?.status]);

  const handleShare = async () => {
    if (!fullLiveUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: deployment?.projectName ?? 'CloudNest Site',
          text: 'Check out my live site on CloudNest:',
          url: fullLiveUrl,
        });
        return;
      } catch {
        // User cancelled share or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(fullLiveUrl);
      toast.success('Live URL copied to clipboard!');
    } catch {
      toast.info(fullLiveUrl);
    }
  };

  const handleRetryDeploy = async () => {
    if (!deployment) return;
    setRedeploying(true);
    try {
      const res = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: deployment.projectId,
          commitMessage: `Retry after v${deployment.version}`,
        }),
      });
      const data = (await res.json()) as { deployment?: EnrichedDeployment; error?: string };
      if (!res.ok || !data.deployment) {
        throw new Error(data.error ?? 'Retry failed.');
      }
      confettiFiredRef.current = false;
      setDeployment(data.deployment);
      toast.success(`Triggered retry deployment v${data.deployment.version}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to redeploy.');
    } finally {
      setRedeploying(false);
    }
  };

  const handleCancelDeploy = async () => {
    if (!deployment) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/deployments/${deployment.id}/cancel`, {
        method: 'POST',
      });
      const data = (await res.json()) as {
        deployment?: EnrichedDeployment;
        error?: string;
      };
      if (!res.ok || !data.deployment) {
        throw new Error(data.error ?? `Unable to cancel deployment (${res.status})`);
      }
      setDeployment(data.deployment);
      toast.success('Deployment cancellation requested safely.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel deployment.');
    } finally {
      setCancelling(false);
    }
  };

  const handleAnalyzeWithAi = async () => {
    if (!deployment) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch(`/api/deployments/${deployment.id}/assist`, {
        method: 'POST',
      });
      const data = (await res.json()) as {
        model?: string;
        diagnosis?: AiDeploymentDiagnosis;
        error?: string;
      };
      if (!res.ok || !data.diagnosis) {
        throw new Error(data.error ?? `AI analysis failed (${res.status})`);
      }
      setAiResult({
        model: data.model ?? 'gemini-2.5-flash-lite',
        diagnosis: data.diagnosis,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to run AI Deployment Assistant.';
      setAiError(message);
      toast.error(message);
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return <PageSkeleton cards={2} label="Connecting to live deployment stream" />;
  }

  if (error || !deployment) {
    return (
      <ErrorState
        message={error ?? 'Deployment not found.'}
        onRetry={() => window.location.reload()}
      />
    );
  }

  const effectiveJobState = resolveEffectiveJobState(deployment);
  const currentStep = stepOrder(effectiveJobState);
  const progress = stepProgress(effectiveJobState);
  const isInFlight =
    deployment.status === 'queued' ||
    deployment.status === 'building' ||
    deployment.status === 'uploading';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href={`/dashboard/projects/${deployment.projectId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {deployment.projectName}
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Deployment v{deployment.version}
            </h1>
            <Badge
              variant={
                deployment.status === 'live' || deployment.status === 'ready'
                  ? 'success'
                  : deployment.status === 'failed' || deployment.status === 'cancelled'
                    ? 'destructive'
                    : 'warning'
              }
              className="capitalize"
            >
              {effectiveJobState}
            </Badge>
            {deployment.buildDurationMs !== null ? (
              <Badge variant="outline">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {(deployment.buildDurationMs / 1000).toFixed(2)}s
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {deployment.commitMessage || `Release v${deployment.version}`} &bull; Storage:{' '}
            <code>{deployment.storagePrefix}/</code>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isInFlight ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={cancelling}
              onClick={() => void handleCancelDeploy()}
            >
              Cancel Build
            </Button>
          ) : null}
          <Button
            type="button"
            variant="glass"
            size="sm"
            loading={redeploying}
            onClick={() => void handleRetryDeploy()}
          >
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            Redeploy
          </Button>
        </div>
      </div>

      {/* Animated Steps & Progress Bar */}
      <Card className="p-6">
        <div className="mb-4 flex items-center justify-between text-xs">
          <span className="font-semibold text-foreground">Deployment Pipeline</span>
          <span className="font-mono text-muted-foreground">{progress}%</span>
        </div>

        <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-secondary">
          <motion.div
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.35 }}
            className={cn(
              'h-full rounded-full',
              effectiveJobState === 'FAILED' || effectiveJobState === 'CANCELLED'
                ? 'bg-red-500'
                : 'brand-gradient',
            )}
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {STEPS.map((step, index) => {
            const isHalted = effectiveJobState === 'FAILED' || effectiveJobState === 'CANCELLED';
            const done = !isHalted && currentStep > index;
            const active = !isHalted && currentStep === index && effectiveJobState !== 'PUBLISHED';
            const finalLive = step.key === 'PUBLISHED' && effectiveJobState === 'PUBLISHED';

            return (
              <div
                key={step.key}
                className={cn(
                  'flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs transition-all',
                  done || finalLive
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                    : active
                      ? 'border-[#E5142B] bg-[#E5142B]/15 text-foreground shadow-glow-sm'
                      : 'border-border bg-background/60 text-muted-foreground',
                )}
              >
                {done || finalLive ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                ) : active ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-[#E5142B]"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/50" />
                )}
                <span className="font-medium">{step.label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Success Celebration Card with URL, QR Code & Share */}
      {isSuccess ? (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card variant="gradient" className="border-[#E5142B]/40 p-6 shadow-card">
            <div className="grid items-center gap-6 md:grid-cols-12">
              <div className="space-y-4 md:col-span-8">
                <Badge variant="success">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Your site is live!
                </Badge>
                <h2 className="font-display text-2xl font-bold text-foreground">
                  {deployment.projectName} v{deployment.version} is published
                </h2>
                <p className="text-sm text-muted-foreground">
                  {deployment.fileCount} optimized file(s) ({formatBytes(deployment.totalBytes)})
                  now serving at{' '}
                  <code className="font-mono text-[#E5142B]">{deployment.liveUrl}</code>.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button asChild variant="gradient">
                    <a href={deployment.liveUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Visit Live Site
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="glass"
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(fullLiveUrl)
                        .then(() => toast.success('Copied live URL!'));
                    }}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy URL
                  </Button>
                  <Button type="button" variant="glass" onClick={() => void handleShare()}>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    Share
                  </Button>
                </div>

                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Security note: Static sites served from a shared user-sites origin (
                  <code>/s/&lt;slug&gt;</code>) are isolated from the CloudNest dashboard origin,
                  but sites sharing one origin are not isolated from each other unless each uses a
                  custom domain or wildcard subdomain.
                </p>
              </div>

              <div className="flex flex-col items-center justify-center md:col-span-4">
                {qrDataUrl ? (
                  <div className="rounded-2xl bg-white p-3 shadow-lg">
                    <img
                      src={qrDataUrl}
                      alt={`QR code for ${deployment.liveUrl}`}
                      className="h-36 w-36"
                    />
                  </div>
                ) : null}
                <span className="mt-2 text-[11px] text-muted-foreground">
                  Scan to open on mobile
                </span>
              </div>
            </div>
          </Card>
        </motion.div>
      ) : null}

      {/* Failure Banner & AI Deployment Assistant */}
      {deployment.status === 'failed' ? (
        <Card className="space-y-4 border-[#E5142B]/40 bg-[#E5142B]/5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#E5142B]"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-display text-sm font-semibold text-foreground">
                  Deployment Failed
                </p>
                <p className="text-xs text-muted-foreground">
                  {deployment.errorMessage || 'Inspect the build logs below for details.'}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="default"
              size="sm"
              loading={aiLoading}
              onClick={() => void handleAnalyzeWithAi()}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI Deployment Assistant
            </Button>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Analyzes redacted build logs server-side with Google Gemini (secrets, tokens, and keys
            are stripped before sending).
          </p>

          {aiError ? (
            <div className="rounded-[10px] border border-[#E5142B]/40 bg-[#08080A] p-3.5 text-xs text-white">
              <p className="font-semibold text-[#E5142B]">AI Assistant Error</p>
              <p className="mt-1 text-[#888888]">{aiError}</p>
            </div>
          ) : null}

          {aiResult ? (
            <div className="space-y-3 rounded-[12px] border border-border bg-card p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                  {aiResult.diagnosis.summary}
                </span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {aiResult.model}
                </Badge>
              </div>

              <div>
                <p className="font-semibold text-foreground">Root Cause</p>
                <p className="mt-1 text-muted-foreground">{aiResult.diagnosis.rootCause}</p>
              </div>

              {aiResult.diagnosis.affectedFiles.length > 0 ? (
                <div>
                  <p className="font-semibold text-foreground">Affected Files</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {aiResult.diagnosis.affectedFiles.map((file) => (
                      <Badge key={file} variant="secondary" className="font-mono text-[10px]">
                        {file}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <p className="font-semibold text-foreground">Suggested Fixes</p>
                <ol className="mt-1.5 list-inside list-decimal space-y-1 text-muted-foreground">
                  {aiResult.diagnosis.suggestedFixes.map((fix, idx) => (
                    <li key={idx}>{fix}</li>
                  ))}
                </ol>
              </div>

              {aiResult.diagnosis.preventionTip ? (
                <p className="border-t border-border pt-2 text-[11px] text-muted-foreground">
                  <strong className="text-foreground">Tip:</strong>{' '}
                  {aiResult.diagnosis.preventionTip}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* Real-Time Build Log Terminal */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-border bg-background/60 py-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Terminal className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Live Build Logs
          </CardTitle>
          <CardDescription className="text-xs">
            Streamed from Firestore <code>deployments/{deployment.id}</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="max-h-80 overflow-y-auto bg-[#08080A] p-4 font-mono text-xs">
          {deployment.logs.length === 0 ? (
            <p className="text-[#888888]">Waiting for build logs...</p>
          ) : (
            <div className="space-y-1.5">
              {deployment.logs.map((entry, idx) => (
                <div key={`${entry.ts}-${idx}`} className="flex gap-3">
                  <span className="shrink-0 text-[#888888]">
                    {new Date(entry.ts).toLocaleTimeString()}
                  </span>
                  <span
                    className={
                      entry.level === 'error'
                        ? 'text-[#E5142B]'
                        : entry.level === 'warn'
                          ? 'text-neutral-300'
                          : 'text-white'
                    }
                  >
                    {entry.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
