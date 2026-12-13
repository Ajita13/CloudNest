import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyCustomDomain } from '@/lib/firebase/domains';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const verifySchema = z.object({
  domainId: z.string().trim().min(1, 'domainId is required'),
});

export async function POST(request: Request) {
  const user = await getAuthenticatedUser('deploy');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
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
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'DNS verification failed.' }, { status: 500 });
  }
}
