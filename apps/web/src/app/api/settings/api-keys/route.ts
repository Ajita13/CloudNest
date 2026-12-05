import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createApiKey, listApiKeys } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { apiKeyScopeSchema } from '@/lib/schemas/firestore';

export const runtime = 'nodejs';

const createKeySchema = z.object({
  name: z.string().trim().min(1, 'Token name is required').max(60),
  scope: apiKeyScopeSchema.default('deploy'),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const keys = await listApiKeys(user.uid);
  return NextResponse.json({ keys }, { headers: { 'Cache-Control': 'no-store' } });
}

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

  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid API key payload.';
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  try {
    const created = await createApiKey(user.uid, parsed.data);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Unable to create API key.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
