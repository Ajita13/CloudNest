import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { deleteUserAccount } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

const deleteAccountSchema = z.object({
  confirmPhrase: z.string().trim().min(1),
});

export async function DELETE(request: NextRequest) {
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

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success || parsed.data.confirmPhrase !== 'DELETE') {
    return NextResponse.json(
      { error: 'Please type DELETE to confirm permanent account deletion.' },
      { status: 400 },
    );
  }

  try {
    await deleteUserAccount(user.uid);
    const env = getServerEnv();
    const res = NextResponse.json({ deleted: true });
    res.cookies.set(env.SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
    });
    return res;
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Failed to delete account.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
