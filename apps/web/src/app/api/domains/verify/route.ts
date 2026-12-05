import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyCustomDomain } from '@/lib/firebase/domains';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

const verifySchema = z.object({
  domainId: z.string().trim().min(1, 'domainId is required'),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid verify payload.' },
        { status: 400 },
      );
    }

    const result = await verifyCustomDomain(user.uid, parsed.data.domainId);
    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'DNS verification failed.' }, { status: 500 });
  }
}
