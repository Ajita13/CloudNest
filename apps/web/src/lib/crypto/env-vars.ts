import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { getServerEnv } from '@/lib/env';

/** Derives a 32-byte AES-256 key from ENV_ENCRYPTION_KEY or Firebase Admin secret material. */
function getAes256Key(): Buffer {
  const env = getServerEnv();
  const seed =
    env.ENV_ENCRYPTION_KEY ||
    env.FIREBASE_ADMIN_PRIVATE_KEY ||
    'cloudnest-dev-fallback-encryption-key-change-in-prod';

  return createHash('sha256').update(seed).digest();
}

export function encryptEnvValue(plaintext: string): {
  encryptedValue: string;
  iv: string;
  authTag: string;
  maskedPreview: string;
} {
  const key = getAes256Key();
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

export function decryptEnvValue(payload: {
  encryptedValue: string;
  iv: string;
  authTag: string;
}): string {
  const key = getAes256Key();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.encryptedValue, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
