import { randomBytes } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { PLAN_CATALOG } from '@/lib/constants/plans';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { applyUserPlanUpgrade } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { userPlanSchema } from '@/lib/schemas/firestore';

export const runtime = 'nodejs';

const checkoutRequestSchema = z.object({
  plan: userPlanSchema,
  provider: z.enum(['razorpay', 'stripe']).default('razorpay'),
});

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = (await request.json()) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = checkoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid plan selection.' }, { status: 400 });
  }

  const targetPlan = parsed.data.plan;
  const planEntry = PLAN_CATALOG.find((item) => item.id === targetPlan);
  if (!planEntry) {
    return NextResponse.json({ error: 'Plan not found.' }, { status: 404 });
  }

  try {
    if (targetPlan === 'free') {
      const updatedUser = await applyUserPlanUpgrade(user.uid, 'free', 'Switched to Free tier');
      return NextResponse.json({ mode: 'instant', plan: 'free', user: updatedUser });
    }

    const serverEnv = getServerEnv();
    const appUrl = getClientEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, '');

    if (parsed.data.provider === 'stripe' && serverEnv.STRIPE_SECRET_KEY) {
      const form = new URLSearchParams({
        mode: 'payment',
        success_url: `${appUrl}/dashboard/settings?tab=billing&provider=stripe&plan=${targetPlan}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/dashboard/settings?tab=billing&checkout=cancelled`,
        customer_email: user.email,
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(planEntry.priceMonthlyUsd * 100),
        'line_items[0][price_data][product_data][name]': `CloudNest ${planEntry.name} Plan`,
        'line_items[0][quantity]': '1',
        'metadata[uid]': user.uid,
        'metadata[plan]': targetPlan,
      });

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serverEnv.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const stripeJson = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !stripeJson.url) {
        throw new ProjectRepositoryError(
          stripeJson.error?.message ?? 'Stripe checkout session creation failed.',
          502,
        );
      }

      return NextResponse.json({
        mode: 'redirect',
        provider: 'stripe',
        checkoutUrl: stripeJson.url,
      });
    }

    if (
      parsed.data.provider === 'razorpay' &&
      serverEnv.RAZORPAY_KEY_ID &&
      serverEnv.RAZORPAY_KEY_SECRET
    ) {
      const basicAuth = Buffer.from(
        `${serverEnv.RAZORPAY_KEY_ID}:${serverEnv.RAZORPAY_KEY_SECRET}`,
      ).toString('base64');

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: planEntry.priceMonthlyInrPaise,
          currency: 'INR',
          receipt: `cn_${user.uid.slice(0, 8)}_${Date.now()}`,
          notes: { uid: user.uid, plan: targetPlan },
        }),
      });

      const rzpJson = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
      if (!rzpRes.ok || !rzpJson.id) {
        throw new ProjectRepositoryError(
          rzpJson.error?.description ?? 'Razorpay order creation failed.',
          502,
        );
      }

      return NextResponse.json({
        mode: 'razorpay',
        provider: 'razorpay',
        keyId: serverEnv.RAZORPAY_KEY_ID,
        orderId: rzpJson.id,
        amountInrPaise: planEntry.priceMonthlyInrPaise,
        currency: 'INR',
        plan: targetPlan,
      });
    }

    // Built-in Sandbox Test Checkout when external gateway keys aren't set
    const testOrderId = `order_test_${randomBytes(6).toString('hex')}`;
    return NextResponse.json({
      mode: 'test_modal',
      provider: parsed.data.provider,
      orderId: testOrderId,
      amountUsd: planEntry.priceMonthlyUsd,
      amountInrPaise: planEntry.priceMonthlyInrPaise,
      plan: targetPlan,
    });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Unable to start checkout.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
