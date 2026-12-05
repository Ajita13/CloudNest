import 'server-only';
import { decryptEnvValue, encryptEnvValue } from '@/lib/crypto/env-vars';
import { getClientEnv, getServerEnv } from '@/lib/env';
import { getAdminDb } from '@/lib/firebase/admin';
import { ProjectRepositoryError } from '@/lib/firebase/projects';

export interface GitHubConnectionStatus {
  connected: boolean;
  oauthConfigured: boolean;
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
  connectedAt: string | null;
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

interface StoredGitHubIntegration {
  connected: boolean;
  githubUserId: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  accessToken: {
    encryptedValue: string;
    iv: string;
    authTag: string;
  };
  connectedAt: string;
  updatedAt: string;
}

export function isGitHubOAuthConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
}

export function getGitHubRedirectUri(): string {
  const appUrl = getClientEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  return `${appUrl}/api/github/callback`;
}

export async function getGitHubConnectionStatus(uid: string): Promise<GitHubConnectionStatus> {
  const oauthConfigured = isGitHubOAuthConfigured();
  const db = getAdminDb();
  if (!db) {
    return {
      connected: false,
      oauthConfigured,
      login: null,
      name: null,
      avatarUrl: null,
      connectedAt: null,
    };
  }

  const snap = await db.collection('users').doc(uid).collection('integrations').doc('github').get();
  if (!snap.exists) {
    return {
      connected: false,
      oauthConfigured,
      login: null,
      name: null,
      avatarUrl: null,
      connectedAt: null,
    };
  }

  const data = snap.data() as Partial<StoredGitHubIntegration>;
  return {
    connected: Boolean(data.connected),
    oauthConfigured,
    login: data.login ?? null,
    name: data.name ?? null,
    avatarUrl: data.avatarUrl ?? null,
    connectedAt: data.connectedAt ?? null,
  };
}

export async function getDecryptedGitHubToken(uid: string): Promise<string | null> {
  const db = getAdminDb();
  if (db) {
    const snap = await db
      .collection('users')
      .doc(uid)
      .collection('integrations')
      .doc('github')
      .get();
    if (snap.exists) {
      const data = snap.data() as StoredGitHubIntegration;
      if (data.connected && data.accessToken) {
        return decryptEnvValue(data.accessToken);
      }
    }
  }
  return getServerEnv().GITHUB_TOKEN ?? null;
}

export async function saveGitHubIntegration(
  uid: string,
  profile: { id: number; login: string; name: string | null; avatar_url: string | null },
  plainToken: string,
): Promise<void> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin Firestore is not configured.', 503);
  }

  const encrypted = encryptEnvValue(plainToken);
  const now = new Date().toISOString();

  const doc: StoredGitHubIntegration = {
    connected: true,
    githubUserId: profile.id,
    login: profile.login,
    name: profile.name,
    avatarUrl: profile.avatar_url,
    accessToken: {
      encryptedValue: encrypted.encryptedValue,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
    },
    connectedAt: now,
    updatedAt: now,
  };

  await db.collection('users').doc(uid).collection('integrations').doc('github').set(doc);
}

export async function disconnectGitHubIntegration(uid: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;
  await db.collection('users').doc(uid).collection('integrations').doc('github').delete();
}

export async function exchangeGitHubOAuthCode(code: string): Promise<string> {
  const env = getServerEnv();
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new ProjectRepositoryError('GitHub OAuth credentials are not configured.', 503);
  }

  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: getGitHubRedirectUri(),
    }),
  });

  const data = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description ?? 'Failed to exchange GitHub OAuth code.');
  }

  return data.access_token;
}

function githubHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CloudNest-Platform',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchGitHubProfile(token: string): Promise<{
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
}> {
  const res = await fetch('https://api.github.com/user', {
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`GitHub user fetch failed (HTTP ${res.status}).`);
  }
  return (await res.json()) as {
    id: number;
    login: string;
    name: string | null;
    avatar_url: string | null;
  };
}

export async function listGitHubRepos(token: string): Promise<GitHubRepoSummary[]> {
  const res = await fetch(
    'https://api.github.com/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator',
    {
      headers: githubHeaders(token),
      cache: 'no-store',
    },
  );

  if (!res.ok) {
    throw new ProjectRepositoryError(`GitHub API error (HTTP ${res.status}).`, 502);
  }

  const raw = (await res.json()) as Array<{
    id: number;
    name: string;
    full_name: string;
    owner: { login: string };
    private: boolean;
    default_branch: string;
    html_url: string;
    updated_at: string;
  }>;

  return raw.map((repo) => ({
    id: repo.id,
    name: repo.name,
    fullName: repo.full_name,
    owner: repo.owner.login,
    private: repo.private,
    defaultBranch: repo.default_branch,
    htmlUrl: repo.html_url,
    updatedAt: repo.updated_at,
  }));
}

export async function listGitHubBranches(
  token: string | null,
  owner: string,
  repo: string,
): Promise<string[]> {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=50`,
    {
      headers: githubHeaders(token),
      cache: 'no-store',
    },
  );

  if (!res.ok) {
    throw new ProjectRepositoryError(`Unable to list branches (HTTP ${res.status}).`, 502);
  }

  const raw = (await res.json()) as Array<{ name: string }>;
  return raw.map((b) => b.name);
}

export async function fetchGitHubRepoZipball(
  token: string | null,
  owner: string,
  repo: string,
  branch: string,
): Promise<Buffer> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball/${encodeURIComponent(branch)}`;
  const res = await fetch(url, {
    headers: githubHeaders(token),
    redirect: 'follow',
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new ProjectRepositoryError(
      `Failed to download repository ZIP from GitHub (HTTP ${res.status}). Check repo visibility & branch.`,
      res.status === 404 ? 404 : 502,
    );
  }

  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}
