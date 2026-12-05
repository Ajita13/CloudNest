import { decodeProtectedHeader, importX509, jwtVerify } from 'jose';

const SESSION_CERTS_URL = 'https://www.googleapis.com/identitytoolkit/v3/relyingparty/publicKeys';
const ID_TOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCacheEntry {
  certs: Record<string, string>;
  expiresAt: number;
}

const certCache = new Map<string, CertCacheEntry>();

async function fetchPublicCerts(url: string): Promise<Record<string, string>> {
  const cached = certCache.get(url);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.certs;
  }

  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to fetch Google public keys: HTTP ${response.status}`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSeconds = maxAgeMatch?.[1] ? Number.parseInt(maxAgeMatch[1], 10) : 3600;

  certCache.set(url, {
    certs,
    expiresAt: Date.now() + maxAgeSeconds * 1000,
  });

  return certs;
}

export interface EdgeVerifiedUser {
  uid: string;
  email: string | null;
  name: string | null;
}

/**
 * Cryptographically verifies a Firebase session cookie or ID token in Next.js Edge Middleware.
 * Returns null for missing, expired, malformed, or untrusted tokens.
 */
export async function verifyFirebaseTokenInEdge(
  token: string,
  projectId: string | undefined,
): Promise<EdgeVerifiedUser | null> {
  if (!token || !projectId) {
    return null;
  }

  try {
    const header = decodeProtectedHeader(token);
    if (header.alg !== 'RS256' || !header.kid) {
      return null;
    }

    // Try Firebase session cookie certs first, then fallback to Firebase ID token certs.
    const certUrls = [
      { url: SESSION_CERTS_URL, issuer: `https://session.firebase.google.com/${projectId}` },
      { url: ID_TOKEN_CERTS_URL, issuer: `https://securetoken.google.com/${projectId}` },
    ];

    for (const candidate of certUrls) {
      const certs = await fetchPublicCerts(candidate.url);
      const pem = certs[header.kid];
      if (!pem) continue;

      const publicKey = await importX509(pem, 'RS256');
      const { payload } = await jwtVerify(token, publicKey, {
        audience: projectId,
        issuer: candidate.issuer,
      });

      if (!payload.sub || typeof payload.sub !== 'string') {
        return null;
      }

      return {
        uid: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : null,
        name: typeof payload.name === 'string' ? payload.name : null,
      };
    }

    return null;
  } catch {
    return null;
  }
}
