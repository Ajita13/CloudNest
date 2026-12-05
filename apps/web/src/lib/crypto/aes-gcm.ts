import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const DEV_FALLBACK_AES_SEED = 'cloudnest-dev-fallback-encryption-key-change-in-prod';

export interface EncryptedAesGcmPayload {
  encryptedValue: string;
  iv: string;
  authTag: string;
  maskedPreview: string;
}

export function deriveAes256Key(seed: string): Buffer {
  return createHash('sha256').update(seed).digest();
}

export function resolveEncryptionSeed(params: {
  nodeEnv: string;
  envEncryptionKey?: string;
  adminPrivateKey?: string;
}): string {
  const explicit = params.envEncryptionKey?.trim();
  if (explicit) {
    if (explicit.length < 16) {
      throw new Error('ENV_ENCRYPTION_KEY must be at least 16 characters long.');
    }
    return explicit;
  }

  if (params.nodeEnv === 'production') {
    throw new Error(
      'ENV_ENCRYPTION_KEY is required in production to encrypt project environment variables and tokens.',
    );
  }

  return params.adminPrivateKey?.trim() || DEV_FALLBACK_AES_SEED;
}

export function encryptAesGcmWithSeed(plaintext: string, seed: string): EncryptedAesGcmPayload {
  const key = deriveAes256Key(seed);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const tail = plaintext.length > 4 ? plaintext.slice(-3) : '';
  const maskedPreview = tail ? `••••••••${tail}` : '••••••••';

  return {
    encryptedValue: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    maskedPreview,
  };
}

/**
 * Decrypts AES-256-GCM ciphertext against candidate seeds in priority order so adding
 * ENV_ENCRYPTION_KEY in production never breaks secrets encrypted earlier under legacy seeds.
 */
export function decryptAesGcmWithCandidateSeeds(
  payload: { encryptedValue: string; iv: string; authTag: string },
  candidateSeeds: Array<string | undefined>,
): string {
  const uniqueSeeds = Array.from(
    new Set(candidateSeeds.map((s) => s?.trim()).filter((s): s is string => Boolean(s))),
  );

  let lastError: unknown = null;
  for (const seed of uniqueSeeds) {
    try {
      const key = deriveAes256Key(seed);
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(payload.encryptedValue, 'base64')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to decrypt secret with available encryption keys.');
}
