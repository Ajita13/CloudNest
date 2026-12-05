import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { getServerEnv, isFirebaseAdminConfigured } from '@/lib/env';
import { getAdminAuth } from '@/lib/firebase/admin';
import { upsertUserDocument } from '@/lib/firebase/session';

const createSessionSchema = z.object({
  idToken: z.string().min(20, 'Valid Firebase ID token is required'),
  displayName: z.string().trim().min(1).max(100).optional(),
});

/** Exchanges a Firebase client ID token for an httpOnly session cookie and upserts users/{uid}. */
export async function POST(request: Request) {
  let env;
  let adminAuth;

  try {
    env = getServerEnv();
    if (!isFirebaseAdminConfigured(env)) {
      return NextResponse.json(
        { error: 'Firebase Admin SDK is not configured on the server.' },
        { status: 503 },
      );
    }

    adminAuth = getAdminAuth();
    if (!adminAuth) {
      return NextResponse.json({ error: 'Firebase Admin Auth unavailable.' }, { status: 503 });
    }
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Firebase Admin SDK initialization failed.';
    return NextResponse.json({ error: message }, { status: 503 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request payload.' },
        { status: 400 },
      );
    }

    const decoded = await adminAuth.verifyIdToken(parsed.data.idToken, true);
    const expiresInMs = env.SESSION_COOKIE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
    const sessionCookie = await adminAuth.createSessionCookie(parsed.data.idToken, {
      expiresIn: expiresInMs,
    });

    const user = await upsertUserDocument(decoded, parsed.data.displayName);

    const response = NextResponse.json({ user });
    response.cookies.set({
      name: env.SESSION_COOKIE_NAME,
      value: sessionCookie,
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(expiresInMs / 1000),
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to verify authentication token.';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}

/** Clears the session cookie and revokes Firebase refresh tokens when possible. */
export async function DELETE() {
  const env = getServerEnv();
  const cookieStore = cookies();
  const existingCookie = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;

  if (existingCookie && isFirebaseAdminConfigured(env)) {
    try {
      const adminAuth = getAdminAuth();
      if (adminAuth) {
        const decoded = await adminAuth.verifySessionCookie(existingCookie);
        await adminAuth.revokeRefreshTokens(decoded.uid);
      }
    } catch {
      // Ignore expired/invalid/uninitialized cookies during sign-out
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: env.SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  return response;
}
