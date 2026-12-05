import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { queryAnalyticsReport } from '@/lib/firebase/analytics';
import { ProjectRepositoryError } from '@/lib/firebase/projects';

export const runtime = 'nodejs';

const querySchema = z.object({
  range: z.enum(['24h', '7d', '30d']).default('7d'),
  projectId: z.string().trim().min(1).optional(),
});

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const parsed = querySchema.safeParse({
    range: request.nextUrl.searchParams.get('range') ?? '7d',
    projectId: request.nextUrl.searchParams.get('projectId') || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid analytics query parameters.' }, { status: 400 });
  }

  try {
    const result = await queryAnalyticsReport(user.uid, {
      range: parsed.data.range,
      projectId: parsed.data.projectId,
    });
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Failed to load analytics.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
