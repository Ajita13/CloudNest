import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { getGitHubRedirectUri, isGitHubOAuthConfigured } from '@/lib/github/client';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login?redirect=/dashboard/settings', request.url));
  }

  const { searchParams } = new URL(request.url);
  const rawNext = searchParams.get('next') ?? '/dashboard/settings';
  const safeNext =
    rawNext.startsWith('/dashboard') && !rawNext.startsWith('//') ? rawNext : '/dashboard/settings';

  const appUrl = getClientEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');

  if (!isGitHubOAuthConfigured()) {
    return NextResponse.redirect(new URL(`${safeNext}?github_error=oauth_not_configured`, appUrl));
  }

  const env = getServerEnv();
  const state = randomBytes(20).toString('hex');
  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', env.GITHUB_CLIENT_ID!);
  authorizeUrl.searchParams.set('redirect_uri', getGitHubRedirectUri());
  authorizeUrl.searchParams.set('scope', 'repo read:user');
  authorizeUrl.searchParams.set('state', state);

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set({
    name: 'cloudnest_gh_state',
    value: JSON.stringify({ state, next: safeNext }),
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });

  return response;
}
