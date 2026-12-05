import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { applyUserPlanUpgrade } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { userPlanSchema } from '@/lib/schemas/firestore';

export const runtime = 'nodejs';

const verifySchema = z.object({
  plan: userPlanSchema,
  provider: z.enum(['razorpay', 'stripe']).default('razorpay'),
  orderId: z.string().trim().min(1),
  paymentId: z.string().trim().optional(),
  signature: z.string().trim().optional(),
  sessionId: z.string().trim().optional(),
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payment verification payload.' }, { status: 400 });
  }

  const serverEnv = getServerEnv();
  const { plan, provider, orderId, paymentId, signature, sessionId } = parsed.data;

  try {
    if (provider === 'stripe' && sessionId && serverEnv.STRIPE_SECRET_KEY) {
      const res = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${serverEnv.STRIPE_SECRET_KEY}` },
        },
      );
      const data = (await res.json()) as { payment_status?: string };
      if (!res.ok || data.payment_status !== 'paid') {
        throw new ProjectRepositoryError('Stripe payment has not been completed.', 402);
      }
    } else if (provider === 'razorpay' && serverEnv.RAZORPAY_KEY_SECRET) {
      if (!paymentId || !signature) {
        throw new ProjectRepositoryError('Missing Razorpay payment signature.', 400);
      }
      const expected = createHmac('sha256', serverEnv.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf-8');
      const providedBuf = Buffer.from(signature, 'utf-8');
      if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
        throw new ProjectRepositoryError('Invalid Razorpay signature.', 400);
      }
    } else {
      return NextResponse.json(
        {
          error:
            'Paid gateway verification is disabled because Stripe/Razorpay keys are not configured.',
        },
        { status: 501 },
      );
    }

    const updatedUser = await applyUserPlanUpgrade(
      user.uid,
      plan,
      `${provider.toUpperCase()} verified checkout (${orderId})`,
    );

    return NextResponse.json({ verified: true, user: updatedUser });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Payment verification failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
