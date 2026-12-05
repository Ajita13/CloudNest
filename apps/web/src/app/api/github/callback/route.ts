import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getClientEnv } from '@/lib/env';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import {
  exchangeGitHubOAuthCode,
  fetchGitHubProfile,
  saveGitHubIntegration,
} from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const appUrl = getClientEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login?redirect=/dashboard/settings', appUrl));
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const returnedState = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const cookieStore = cookies();
  const rawCookie = cookieStore.get('cloudnest_gh_state')?.value;
  let storedState: { state: string; next: string } | null = null;
  if (rawCookie) {
    try {
      storedState = JSON.parse(rawCookie) as { state: string; next: string };
    } catch {
      storedState = null;
    }
  }

  const nextPath = storedState?.next?.startsWith('/dashboard')
    ? storedState.next
    : '/dashboard/settings';

  const clearAndRedirect = (target: string) => {
    const res = NextResponse.redirect(new URL(target, appUrl));
    res.cookies.set({ name: 'cloudnest_gh_state', value: '', path: '/', maxAge: 0 });
    return res;
  };

  if (oauthError) {
    return clearAndRedirect(`${nextPath}?github_error=${encodeURIComponent(oauthError)}`);
  }

  if (!code || !returnedState || !storedState || returnedState !== storedState.state) {
    return clearAndRedirect(`${nextPath}?github_error=invalid_oauth_state`);
  }

  try {
    const accessToken = await exchangeGitHubOAuthCode(code);
    const profile = await fetchGitHubProfile(accessToken);
    await saveGitHubIntegration(user.uid, profile, accessToken);
    return clearAndRedirect(`${nextPath}?github=connected`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'oauth_exchange_failed';
    return clearAndRedirect(`${nextPath}?github_error=${encodeURIComponent(msg)}`);
  }
}
