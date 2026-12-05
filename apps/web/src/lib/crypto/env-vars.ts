import 'server-only';
import { getServerEnv } from '@/lib/env';
import {
  decryptAesGcmWithCandidateSeeds,
  DEV_FALLBACK_AES_SEED,
  encryptAesGcmWithSeed,
  resolveEncryptionSeed,
  type EncryptedAesGcmPayload,
} from '@/lib/crypto/aes-gcm';

export function encryptEnvValue(plaintext: string): EncryptedAesGcmPayload {
  const env = getServerEnv();
  const seed = resolveEncryptionSeed({
    nodeEnv: env.NODE_ENV,
    envEncryptionKey: env.ENV_ENCRYPTION_KEY,
    adminPrivateKey: env.FIREBASE_ADMIN_PRIVATE_KEY,
  });
  return encryptAesGcmWithSeed(plaintext, seed);
}

export function decryptEnvValue(payload: {
  encryptedValue: string;
  iv: string;
  authTag: string;
}): string {
  const env = getServerEnv();
  return decryptAesGcmWithCandidateSeeds(payload, [
    env.ENV_ENCRYPTION_KEY,
    env.FIREBASE_ADMIN_PRIVATE_KEY,
    DEV_FALLBACK_AES_SEED,
  ]);
}
