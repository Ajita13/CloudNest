'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, CreditCard, ShieldCheck } from 'lucide-react';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { PLAN_CATALOG } from '@/lib/constants/plans';
import type { BillingUsageSnapshot } from '@/lib/firebase/account';
import type { UserDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';

type CheckoutProvider = 'razorpay' | 'stripe';

interface ExtendedBillingUsage extends BillingUsageSnapshot {
  gatewaysConfigured?: {
    stripe: boolean;
    razorpay: boolean;
  };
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [usageData, setUsageData] = useState<ExtendedBillingUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<CheckoutProvider>('stripe');
  const [busyPlan, setBusyPlan] = useState<UserDoc['plan'] | null>(null);

  const loadUsage = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/billing/usage', { cache: 'no-store' });
      const data = (await res.json()) as ExtendedBillingUsage & { error?: string };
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

  useEffect(() => {
    const cancelled = searchParams.get('checkout');
    if (cancelled === 'cancelled') {
      toast.info('Checkout cancelled. No charges were made.');
      router.replace('/dashboard/settings?tab=billing', { scroll: false });
      return;
    }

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
        } else {
          toast.error('Stripe checkout session could not be verified.');
        }
      } catch {
        toast.error('Unable to verify Stripe checkout session.');
      } finally {
        router.replace('/dashboard/settings?tab=billing', { scroll: false });
      }
    })();
  }, [loadUsage, refreshUser, router, searchParams, toast]);

  const openRazorpayModal = async (payload: {
    keyId: string;
    orderId: string;
    amountInrPaise: number;
    currency: string;
    plan: UserDoc['plan'];
  }) => {
    await new Promise<void>((resolve, reject) => {
      const w = window as Window & {
        Razorpay?: new (opts: Record<string, unknown>) => { open(): void };
      };
      if (w.Razorpay) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
      document.head.appendChild(script);
    });

    const w = window as Window & {
      Razorpay?: new (opts: Record<string, unknown>) => { open(): void };
    };
    if (!w.Razorpay) {
      throw new Error('Razorpay Checkout is unavailable on this host.');
    }

    await new Promise<void>((resolve, reject) => {
      const instance = new w.Razorpay!({
        key: payload.keyId,
        amount: payload.amountInrPaise,
        currency: payload.currency,
        name: 'CloudNest',
        description: `${payload.plan.toUpperCase()} Plan Subscription`,
        order_id: payload.orderId,
        handler: async (resp: {
          razorpay_payment_id?: string;
          razorpay_order_id?: string;
          razorpay_signature?: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/billing/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                plan: payload.plan,
                provider: 'razorpay',
                orderId: resp.razorpay_order_id ?? payload.orderId,
                paymentId: resp.razorpay_payment_id,
                signature: resp.razorpay_signature,
              }),
            });
            const verifyJson = (await verifyRes.json()) as { error?: string };
            if (!verifyRes.ok) {
              throw new Error(verifyJson.error ?? 'Payment verification failed.');
            }
            toast.success(`Plan upgraded to ${payload.plan.toUpperCase()}!`);
            await Promise.all([refreshUser(), loadUsage()]);
            resolve();
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Payment verification failed.'));
          }
        },
        modal: {
          ondismiss: () => resolve(),
        },
      });
      instance.open();
    });
  };

  const handleSelectPlan = async (targetPlan: UserDoc['plan']) => {
    setBusyPlan(targetPlan);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: targetPlan, provider }),
      });

      const data = (await res.json()) as {
        mode?: 'instant' | 'redirect' | 'razorpay';
        checkoutUrl?: string;
        keyId?: string;
        orderId?: string;
        amountInrPaise?: number;
        currency?: string;
        plan?: UserDoc['plan'];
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

      if (
        data.mode === 'razorpay' &&
        data.keyId &&
        data.orderId &&
        typeof data.amountInrPaise === 'number' &&
        data.currency
      ) {
        await openRazorpayModal({
          keyId: data.keyId,
          orderId: data.orderId,
          amountInrPaise: data.amountInrPaise,
          currency: data.currency,
          plan: data.plan ?? targetPlan,
        });
        return;
      }

      throw new Error('Payment gateway client checkout is not initialized on this host.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start checkout.');
    } finally {
      setBusyPlan(null);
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
  const paidGatewayAvailable = Boolean(
    usageData?.gatewaysConfigured?.stripe || usageData?.gatewaysConfigured?.razorpay,
  );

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
            <CardTitle>Current Usage &amp; Quotas</CardTitle>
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

      {/* Honest Gateway Notice */}
      <div className="flex flex-col gap-3 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 text-sm">
          {paidGatewayAvailable ? (
            <CreditCard className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          )}
          <span className="font-medium text-foreground">
            {paidGatewayAvailable
              ? 'Payment Gateway Configured'
              : 'Free Plan Enforced — Paid Upgrades Disabled'}
          </span>
          <Badge variant="outline" className="text-[11px]">
            {paidGatewayAvailable ? 'Live Verification' : 'No Mock Billing'}
          </Badge>
        </div>
        {paidGatewayAvailable ? (
          <div className="inline-flex rounded-xl border border-border bg-background/60 p-1">
            {(['stripe', 'razorpay'] as const).map((gw) => (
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
                {gw}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            Quotas enforced at 5 projects, 500 MB storage, and 1 custom domain.
          </span>
        )}
      </div>

      {/* Plan Cards */}
      <div className="grid gap-5 lg:grid-cols-3">
        {PLAN_CATALOG.map((plan) => {
          const isCurrent = plan.id === activePlan;
          const highlighted = plan.id === 'pro';
          const upgradeBlocked = plan.id !== 'free' && !paidGatewayAvailable;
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
                  </div>
                </CardHeader>

                <CardContent>
                  <ul className="space-y-2.5 text-sm">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-muted-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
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
                  disabled={isCurrent || upgradeBlocked || busyPlan !== null}
                  loading={busyPlan === plan.id}
                  onClick={() => void handleSelectPlan(plan.id)}
                >
                  {isCurrent
                    ? 'Current Plan'
                    : upgradeBlocked
                      ? 'Billing Gateway Not Configured'
                      : plan.id === 'free'
                        ? 'Switch to Free'
                        : `Upgrade to ${plan.name}`}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
