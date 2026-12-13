import { NextResponse } from 'next/server';
import { FormSubmissionError, listProjectFormSubmissions } from '@/lib/firebase/forms';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const submissions = await listProjectFormSubmissions(user.uid, context.params.id);
    return NextResponse.json({ submissions }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    if (err instanceof FormSubmissionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to load form submissions.' }, { status: 500 });
  }
}
