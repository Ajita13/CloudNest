import { NextResponse } from 'next/server';
import { z } from 'zod';
import { listProjectEnvVars, upsertProjectEnvVar } from '@/lib/firebase/env-vars';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';
import { envVarTargetSchema } from '@/lib/schemas/firestore';

export const dynamic = 'force-dynamic';

const upsertEnvSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Key must contain letters, numbers, and underscores only'),
  value: z.string().min(1, 'Value is required').max(4000),
  target: envVarTargetSchema.default('all'),
});

export async function GET(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const envVars = await listProjectEnvVars(context.params.id, user.uid);
    return NextResponse.json({ envVars });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load environment variables.' }, { status: 500 });
  }
}

export async function POST(request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = upsertEnvSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid environment variable payload.' },
        { status: 400 },
      );
    }

    const envVar = await upsertProjectEnvVar(context.params.id, user.uid, parsed.data);
    return NextResponse.json({ envVar }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to save environment variable.' }, { status: 500 });
  }
}
