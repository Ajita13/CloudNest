import { z } from 'zod';

const optionalNonEmpty = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value))
  .optional();

export const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().trim().min(1).default('cloudnest.app'),
  NEXT_PUBLIC_SITES_ORIGIN: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_API_KEY: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: optionalNonEmpty,
  NEXT_PUBLIC_FIREBASE_APP_ID: optionalNonEmpty,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

/** Parses public NEXT_PUBLIC_* variables safe for client bundles. */
export function getClientEnv(): ClientEnv {
  return clientEnvSchema.parse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    NEXT_PUBLIC_SITES_ORIGIN: process.env.NEXT_PUBLIC_SITES_ORIGIN,
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });
}

/** Checks whether all required public Firebase client keys are present. */
export function isFirebaseClientConfigured(env: ClientEnv = getClientEnv()): boolean {
  return Boolean(
    env.NEXT_PUBLIC_FIREBASE_API_KEY &&
    env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET &&
    env.NEXT_PUBLIC_FIREBASE_APP_ID,
  );
}

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FIREBASE_ADMIN_PROJECT_ID: optionalNonEmpty,
  FIREBASE_ADMIN_CLIENT_EMAIL: optionalNonEmpty,
  FIREBASE_ADMIN_PRIVATE_KEY: optionalNonEmpty,
  FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64: optionalNonEmpty,
  FIREBASE_STORAGE_BUCKET: optionalNonEmpty,
  S3_ENDPOINT: optionalNonEmpty,
  S3_REGION: optionalNonEmpty,
  S3_BUCKET: optionalNonEmpty,
  S3_ACCESS_KEY_ID: optionalNonEmpty,
  S3_SECRET_ACCESS_KEY: optionalNonEmpty,
  S3_FORCE_PATH_STYLE: optionalNonEmpty,
  BUILD_WORKER_TOKEN: optionalNonEmpty,
  SESSION_COOKIE_NAME: z.string().trim().min(1).default('cloudnest_session'),
  SESSION_COOKIE_MAX_AGE_DAYS: z.coerce.number().int().min(1).max(14).default(5),
  ENV_ENCRYPTION_KEY: optionalNonEmpty,
  GITHUB_TOKEN: optionalNonEmpty,
  GITHUB_CLIENT_ID: optionalNonEmpty,
  GITHUB_CLIENT_SECRET: optionalNonEmpty,
  GITHUB_WEBHOOK_SECRET: optionalNonEmpty,
  STRIPE_SECRET_KEY: optionalNonEmpty,
  RAZORPAY_KEY_ID: optionalNonEmpty,
  RAZORPAY_KEY_SECRET: optionalNonEmpty,
  GEMINI_API_KEY: optionalNonEmpty,
  GEMINI_MODEL: optionalNonEmpty,
  CUSTOM_DOMAIN_CNAME_TARGET: optionalNonEmpty,
  CUSTOM_DOMAIN_A_RECORD: optionalNonEmpty,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Parses server-only secrets. Must never be imported in client components. */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() cannot be called in a browser environment.');
  }

  return serverEnvSchema.parse({
    NODE_ENV: process.env.NODE_ENV,
    FIREBASE_ADMIN_PROJECT_ID: process.env.FIREBASE_ADMIN_PROJECT_ID,
    FIREBASE_ADMIN_CLIENT_EMAIL: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    FIREBASE_ADMIN_PRIVATE_KEY: process.env.FIREBASE_ADMIN_PRIVATE_KEY,
    FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64: process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64,
    FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET,
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_REGION: process.env.S3_REGION,
    S3_BUCKET: process.env.S3_BUCKET,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_FORCE_PATH_STYLE: process.env.S3_FORCE_PATH_STYLE,
    BUILD_WORKER_TOKEN: process.env.BUILD_WORKER_TOKEN,
    SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME,
    SESSION_COOKIE_MAX_AGE_DAYS: process.env.SESSION_COOKIE_MAX_AGE_DAYS,
    ENV_ENCRYPTION_KEY: process.env.ENV_ENCRYPTION_KEY,
    GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
    GITHUB_WEBHOOK_SECRET: process.env.GITHUB_WEBHOOK_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    CUSTOM_DOMAIN_CNAME_TARGET: process.env.CUSTOM_DOMAIN_CNAME_TARGET,
    CUSTOM_DOMAIN_A_RECORD: process.env.CUSTOM_DOMAIN_A_RECORD,
  });
}

/** Checks whether Firebase Admin credentials are available on the server. */
export function isFirebaseAdminConfigured(env: ServerEnv = getServerEnv()): boolean {
  if (env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64) {
    return true;
  }
  return Boolean(
    env.FIREBASE_ADMIN_PROJECT_ID &&
    env.FIREBASE_ADMIN_CLIENT_EMAIL &&
    env.FIREBASE_ADMIN_PRIVATE_KEY,
  );
}
