import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const MIN_FORM_ELAPSED_MS = 800;
export const MAX_FORM_TOKEN_AGE_MS = 24 * 60 * 60 * 1000;

function deriveFormSigningKey(): Buffer {
  if (typeof window !== 'undefined') {
    throw new Error('Form token helpers can only run on the server.');
  }
  const seed =
    process.env.ENV_ENCRYPTION_KEY?.trim() ||
    process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim() ||
    process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64?.trim() ||
    process.env.GITHUB_WEBHOOK_SECRET?.trim() ||
    '';
  if (!seed) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Server signing secret is required to issue or verify public form tokens.');
    }
    return createHash('sha256').update('cn-form-token:cloudnest-dev-form-hmac-seed').digest();
  }
  return createHash('sha256').update(`cn-form-token:${seed}`).digest();
}

export function issuePublicFormToken(slug: string, issuedAtMs: number = Date.now()): string {
  const normalizedSlug = slug.trim().toLowerCase();
  const payload = `${normalizedSlug}:${issuedAtMs}`;
  const sig = createHmac('sha256', deriveFormSigningKey()).update(payload).digest('hex');
  return `${normalizedSlug}.${issuedAtMs}.${sig}`;
}

export type VerifyFormTokenResult =
  | { ok: true; issuedAtMs: number }
  | { ok: false; code: 'missing' | 'invalid' | 'expired' | 'too_fast'; reason: string };

export function verifyPublicFormToken(
  token: string | undefined | null,
  expectedSlug: string,
  options?: {
    nowMs?: number;
    minElapsedMs?: number;
    maxAgeMs?: number;
  },
): VerifyFormTokenResult {
  const raw = typeof token === 'string' ? token.trim() : '';
  if (!raw) {
    return {
      ok: false,
      code: 'missing',
      reason: 'Form verification session missing. Please refresh the page and submit again.',
    };
  }

  const lastDot = raw.lastIndexOf('.');
  const secondLastDot = lastDot > 0 ? raw.lastIndexOf('.', lastDot - 1) : -1;
  if (lastDot <= 0 || secondLastDot <= 0) {
    return {
      ok: false,
      code: 'invalid',
      reason: 'Form verification token is invalid. Please refresh the page and submit again.',
    };
  }

  const tokenSlug = raw.slice(0, secondLastDot).toLowerCase();
  const issuedAtStr = raw.slice(secondLastDot + 1, lastDot);
  const sigHex = raw.slice(lastDot + 1);

  if (tokenSlug !== expectedSlug.trim().toLowerCase() || !/^\d{10,16}$/.test(issuedAtStr)) {
    return {
      ok: false,
      code: 'invalid',
      reason: 'Form verification token does not match this site. Please refresh and try again.',
    };
  }

  const issuedAtMs = Number(issuedAtStr);
  if (!Number.isFinite(issuedAtMs)) {
    return {
      ok: false,
      code: 'invalid',
      reason: 'Form verification timestamp is invalid. Please refresh and try again.',
    };
  }

  const expectedSig = createHmac('sha256', deriveFormSigningKey())
    .update(`${tokenSlug}:${issuedAtMs}`)
    .digest('hex');

  const sigBuf = Buffer.from(sigHex, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return {
      ok: false,
      code: 'invalid',
      reason: 'Form verification signature failed. Please refresh the page and submit again.',
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const minElapsedMs = options?.minElapsedMs ?? MIN_FORM_ELAPSED_MS;
  const maxAgeMs = options?.maxAgeMs ?? MAX_FORM_TOKEN_AGE_MS;
  const elapsedMs = nowMs - issuedAtMs;

  if (elapsedMs < -5_000) {
    return {
      ok: false,
      code: 'invalid',
      reason: 'Form verification timestamp is invalid. Please refresh and try again.',
    };
  }
  if (elapsedMs < minElapsedMs) {
    return {
      ok: false,
      code: 'too_fast',
      reason:
        'Submission was sent too quickly after page load. Please wait a moment and try again.',
    };
  }
  if (elapsedMs > maxAgeMs) {
    return {
      ok: false,
      code: 'expired',
      reason: 'Your form session has expired. Please refresh the page and submit again.',
    };
  }

  return { ok: true, issuedAtMs };
}
