import { NextResponse } from 'next/server';
import { checkSlugAvailability, ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { slugCheckQuerySchema } from '@/lib/schemas/projects';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawSlug = searchParams.get('slug') ?? '';
  const parsed = slugCheckQuerySchema.safeParse({ slug: rawSlug });
  if (!parsed.success) {
    return NextResponse.json(
      {
        available: false,
        reason: parsed.error.issues[0]?.message ?? 'Invalid slug format.',
      },
      { status: 200 },
    );
  }

  try {
    const result = await checkSlugAvailability(parsed.data.slug);
    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to check slug availability.' }, { status: 500 });
  }
}
