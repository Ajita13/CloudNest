import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { getBillingUsage } from '@/lib/firebase/account';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const env = getServerEnv();
  const stripeEnabled = Boolean(env.STRIPE_SECRET_KEY);
  const razorpayEnabled = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const usage = await getBillingUsage(user);

  return NextResponse.json(
    {
      ...usage,
      gatewaysConfigured: {
        stripe: stripeEnabled,
        razorpay: razorpayEnabled,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
