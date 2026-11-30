import { z } from 'zod';

const booleanString = z.union([z.boolean(), z.string()]).transform((val) => {
  if (typeof val === 'boolean') return val;
  return val.toLowerCase() === 'true' || val === '1';
});

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().min(1).default('CloudNest'),
  WEB_URL: z.string().url().default('http://localhost:3000'),
  API_URL: z.string().url().default('http://localhost:4000'),
  HOSTING_BASE_DOMAIN: z.string().min(1).default('cloudnest.localhost'),

  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://127.0.0.1:3000'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default(
      'postgresql://cloudnest:cloudnest_dev_password@localhost:5432/cloudnest?schema=public',
    ),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('cloudnest-artifacts'),
  S3_ACCESS_KEY: z.string().min(1).default('cloudnest_minio'),
  S3_SECRET_KEY: z.string().min(1).default('cloudnest_minio_secret'),
  S3_FORCE_PATH_STYLE: booleanString.default(true),

  MAIL_PROVIDER: z.enum(['smtp', 'mock']).default('smtp'),
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: booleanString.default(false),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  MAIL_FROM: z.string().email().default('noreply@cloudnest.localhost'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev_access_secret_replace_with_at_least_32_characters_hex'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev_refresh_secret_replace_with_at_least_32_characters_hex'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('10m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),

  ENCRYPTION_MASTER_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_MASTER_KEY must be a 64-character hex string')
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),

  OAUTH_MOCK_MODE: booleanString.default(true),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:4000/api/v1/auth/google/callback'),
  GITHUB_CLIENT_ID: z.string().optional().default(''),
  GITHUB_CLIENT_SECRET: z.string().optional().default(''),
  GITHUB_REDIRECT_URI: z.string().default('http://localhost:4000/api/v1/auth/github/callback'),

  TURNSTILE_SECRET_KEY: z.string().optional().default(''),

  BUILD_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),
  BUILD_TIMEOUT_MS: z.coerce.number().int().min(10000).max(900000).default(180000),
  BUILD_SANDBOX_IMAGE: z.string().min(1).default('cloudnest-builder:latest'),
  BUILD_SANDBOX_MEMORY_MB: z.coerce.number().int().min(128).max(8192).default(512),
  BUILD_SANDBOX_CPUS: z.coerce.number().min(0.25).max(8).default(1),
  BUILD_DOCKER_NETWORK: z.string().min(1).default('cloudnest-build-restricted'),

  AI_PROVIDER: z.enum(['mock', 'openai', 'gemini']).default('mock'),
  AI_API_KEY: z.string().optional().default(''),

  BILLING_PROVIDER: z.enum(['mock', 'stripe']).default('mock'),
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export const webEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_API_URL: z.string().url().default('http://localhost:4000'),
  NEXT_PUBLIC_WS_URL: z.string().url().default('http://localhost:4000'),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(''),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const parsed = serverEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${details}`);
  }
  return parsed.data;
}

export function parseWebEnv(raw: Record<string, string | undefined>): WebEnv {
  const parsed = webEnvSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid web environment configuration: ${details}`);
  }
  return parsed.data;
}
