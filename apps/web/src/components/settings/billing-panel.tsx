'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, CreditCard, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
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
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { PLAN_CATALOG } from '@/lib/constants/plans';
import type { BillingUsageSnapshot } from '@/lib/firebase/account';
import type { UserDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';

type CheckoutProvider = 'razorpay' | 'stripe';

interface TestCheckoutState {
  plan: UserDoc['plan'];
  provider: CheckoutProvider;
  orderId: string;
  amountUsd: number;
  amountInrPaise: number;
}

function UsageMeter({
  label,
  usedText,
  limitText,
  percent,
}: {
  label: string;
  usedText: string;
  limitText: string;
  percent: number;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {usedText} / {limitText}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            clamped > 85 ? 'bg-[#C20F23]' : 'bg-[#E5142B]'
          }`}
          style={{ width: `${Math.max(clamped > 0 ? 4 : 0, clamped)}%` }}
        />
      </div>
    </div>
  );
}

export function BillingPanel() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [usageData, setUsageData] = useState<BillingUsageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<CheckoutProvider>('razorpay');
  const [busyPlan, setBusyPlan] = useState<UserDoc['plan'] | null>(null);
  const [testCheckout, setTestCheckout] = useState<TestCheckoutState | null>(null);
  const [verifying, setVerifying] = useState(false);

  const loadUsage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/billing/usage', { cache: 'no-store' });
      const data = (await res.json()) as BillingUsageSnapshot & { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to load billing usage.');
      }
      setUsageData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  // Verify Stripe Checkout redirect return if ?session_id=... is present
  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    const returnedPlan = searchParams.get('plan') as UserDoc['plan'] | null;
    if (!sessionId || !returnedPlan) return;

    void (async () => {
      try {
        const res = await fetch('/api/billing/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plan: returnedPlan,
            provider: 'stripe',
            orderId: sessionId,
            sessionId,
          }),
        });
        if (res.ok) {
          toast.success(`Plan upgraded to ${returnedPlan.toUpperCase()}!`);
          await Promise.all([refreshUser(), loadUsage()]);
        }
      } catch {
        toast.error('Unable to verify Stripe checkout session.');
      }
    })();
  }, [loadUsage, refreshUser, searchParams, toast]);

  const handleSelectPlan = async (targetPlan: UserDoc['plan']) => {
    setBusyPlan(targetPlan);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: targetPlan, provider }),
      });

      const data = (await res.json()) as {
        mode?: 'instant' | 'redirect' | 'razorpay' | 'test_modal';
        checkoutUrl?: string;
        orderId?: string;
        amountUsd?: number;
        amountInrPaise?: number;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error ?? 'Checkout initiation failed.');
      }

      if (data.mode === 'instant') {
        toast.success('Switched to Free plan.');
        await Promise.all([refreshUser(), loadUsage()]);
        return;
      }

      if (data.mode === 'redirect' && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      if (data.orderId) {
        setTestCheckout({
          plan: targetPlan,
          provider,
          orderId: data.orderId,
          amountUsd: data.amountUsd ?? 19,
          amountInrPaise: data.amountInrPaise ?? 149900,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setBusyPlan(null);
    }
  };

  const handleConfirmTestPayment = async () => {
    if (!testCheckout) return;
    setVerifying(true);
    try {
      const res = await fetch('/api/billing/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: testCheckout.plan,
          provider: testCheckout.provider,
          orderId: testCheckout.orderId,
          paymentId: `pay_test_${Date.now()}`,
        }),
      });
      const data = (await res.json()) as { verified?: boolean; error?: string };
      if (!res.ok || !data.verified) {
        throw new Error(data.error ?? 'Payment verification failed.');
      }
      toast.success(`Upgraded to ${testCheckout.plan.toUpperCase()}! Limits updated in Firestore.`);
      setTestCheckout(null);
      await Promise.all([refreshUser(), loadUsage()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  if (loading && !usageData) {
    return <PageSkeleton />;
  }

  if (error && !usageData) {
    return <ErrorState message={error} onRetry={() => void loadUsage()} />;
  }

  const activePlan = usageData?.plan ?? 'free';
  const limits = usageData?.limits;
  const usage = usageData?.usage;

  const storagePercent =
    limits && usage && limits.maxStorageBytes > 0
      ? (usage.storageBytes / limits.maxStorageBytes) * 100
      : 0;
  const projectsPercent =
    limits && usage && limits.maxProjects > 0
      ? (usage.projectsCount / limits.maxProjects) * 100
      : 0;
  const domainsPercent =
    limits && usage && limits.maxCustomDomains > 0
      ? (usage.customDomainsCount / limits.maxCustomDomains) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* Usage Meters */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Current Usage & Quotas</CardTitle>
            <CardDescription>
              Real-time Firestore resource allocation for your active{' '}
              <span className="font-semibold capitalize text-foreground">{activePlan}</span> tier.
            </CardDescription>
          </div>
          <Badge variant="default" className="w-fit capitalize">
            {activePlan} Plan Active
          </Badge>
        </CardHeader>
        <CardContent className="grid gap-5 md:grid-cols-3">
          <UsageMeter
            label="Cloud Storage"
            usedText={formatBytes(usage?.storageBytes ?? 0)}
            limitText={formatBytes(limits?.maxStorageBytes ?? 0)}
            percent={storagePercent}
          />
          <UsageMeter
            label="Active Projects"
            usedText={String(usage?.projectsCount ?? 0)}
            limitText={String(limits?.maxProjects ?? 0)}
            percent={projectsPercent}
          />
          <UsageMeter
            label="Custom Domains"
            usedText={String(usage?.customDomainsCount ?? 0)}
            limitText={String(limits?.maxCustomDomains ?? 0)}
            percent={domainsPercent}
          />
        </CardContent>
      </Card>

      {/* Gateway Mode Selector */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 text-sm">
          <CreditCard className="h-4 w-4 text-primary" />
          <span className="font-medium text-foreground">Test-Mode Checkout Gateway</span>
          <Badge variant="outline" className="text-[11px]">
            Sandbox Safe
          </Badge>
        </div>
        <div className="inline-flex rounded-xl border border-border bg-background/60 p-1">
          {(['razorpay', 'stripe'] as const).map((gw) => (
            <button
              key={gw}
              type="button"
              onClick={() => setProvider(gw)}
              className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors ${
                provider === gw
                  ? 'bg-[#E5142B] text-white'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {gw} (Test)
            </button>
          ))}
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid gap-5 lg:grid-cols-3">
        {PLAN_CATALOG.map((plan) => {
          const isCurrent = plan.id === activePlan;
          const highlighted = plan.id === 'pro';
          return (
            <Card
              key={plan.id}
              className={`relative flex flex-col justify-between ${
                highlighted ? 'border-[#E5142B] ring-1 ring-[#E5142B]/30' : ''
              }`}
            >
              <div>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    {plan.badge && (
                      <Badge variant={highlighted ? 'default' : 'secondary'}>{plan.badge}</Badge>
                    )}
                  </div>
                  <CardDescription>{plan.tagline}</CardDescription>
                  <div className="pt-3">
                    <span className="text-3xl font-bold tracking-tight">
                      ${plan.priceMonthlyUsd}
                    </span>
                    <span className="text-xs text-muted-foreground"> / month</span>
                    {plan.priceMonthlyInrPaise > 0 && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        or ₹{(plan.priceMonthlyInrPaise / 100).toLocaleString('en-IN')}/mo via
                        Razorpay
                      </p>
                    )}
                  </div>
                </CardHeader>

                <CardContent>
                  <ul className="space-y-2.5 text-sm">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-muted-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </div>

              <div className="p-6 pt-0">
                <Button
                  type="button"
                  variant={isCurrent ? 'outline' : highlighted ? 'default' : 'secondary'}
                  className="w-full"
                  disabled={isCurrent || busyPlan !== null}
                  loading={busyPlan === plan.id}
                  onClick={() => void handleSelectPlan(plan.id)}
                >
                  {isCurrent
                    ? 'Current Plan'
                    : plan.id === 'free'
                      ? 'Switch to Free'
                      : `Upgrade to ${plan.name}`}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Embedded Sandbox Test Checkout Modal */}
      <Dialog
        open={Boolean(testCheckout)}
        onOpenChange={(open) => {
          if (!open && !verifying) setTestCheckout(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {testCheckout?.provider === 'stripe' ? 'Stripe Test Mode' : 'Razorpay Test Mode'}
              </Badge>
            </div>
            <DialogTitle className="pt-2">
              Complete CloudNest {testCheckout?.plan.toUpperCase()} Upgrade
            </DialogTitle>
            <DialogDescription>
              No real money is charged. Simulate checkout approval to unlock higher storage and
              project limits in Firestore.
            </DialogDescription>
          </DialogHeader>

          {testCheckout && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border/80 bg-background/60 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Order ID</span>
                  <code className="font-mono text-xs">{testCheckout.orderId}</code>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Test Instrument</span>
                  <span className="font-mono text-xs">
                    {testCheckout.provider === 'razorpay'
                      ? 'success@razorpay (UPI Test)'
                      : '4242 •••• •••• 4242'}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3 font-semibold">
                  <span>Total (Test Charge)</span>
                  <span>
                    {testCheckout.provider === 'razorpay'
                      ? `₹${(testCheckout.amountInrPaise / 100).toLocaleString('en-IN')}`
                      : `$${testCheckout.amountUsd}.00`}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTestCheckout(null)}
                  disabled={verifying}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  loading={verifying}
                  onClick={() => void handleConfirmTestPayment()}
                >
                  <Zap className="mr-1.5 h-4 w-4" />
                  Approve Test Payment
                </Button>
              </div>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <Sparkles className="h-3 w-3 text-primary" />
                Set STRIPE_SECRET_KEY or RAZORPAY_KEY_ID/SECRET to use hosted test gateways.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
