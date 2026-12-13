import { z } from 'zod';
import { aiProjectBlueprintSchema } from '@/lib/ai/blueprint-schema';
import { builderDocumentSchema } from '@/lib/builder/types';

/** Normalized ISO timestamp or epoch string accepted at API boundaries. */
export const isoDateSchema = z.string().datetime();

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Slug must be at least 3 characters')
  .max(48, 'Slug must be 48 characters or fewer')
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Use lowercase letters, numbers, and hyphens only');

export const userPlanSchema = z.enum(['free', 'pro', 'team']);
export const themeModeSchema = z.enum(['dark', 'light', 'system']);
export const accentColorSchema = z.enum(['blue', 'violet', 'emerald', 'amber', 'rose']);

export const notificationPreferencesSchema = z.object({
  deploySuccess: z.boolean().default(true),
  deployFailed: z.boolean().default(true),
  domainVerified: z.boolean().default(true),
  weeklyDigest: z.boolean().default(false),
});

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const userDocSchema = z.object({
  uid: z.string().min(1),
  name: z.string().min(1).max(100),
  email: z.string().email(),
  photoURL: z.string().url().nullable(),
  defaultTheme: themeModeSchema.default('dark'),
  accentColor: accentColorSchema.default('blue'),
  notifications: notificationPreferencesSchema.default({
    deploySuccess: true,
    deployFailed: true,
    domainVerified: true,
    weeklyDigest: false,
  }),
  onboardingCompleted: z.boolean().default(false),
  plan: userPlanSchema.default('free'),
  storageUsed: z.number().int().nonnegative().default(0),
  limits: z.object({
    maxProjects: z.number().int().nonnegative(),
    maxStorageBytes: z.number().int().nonnegative(),
    maxCustomDomains: z.number().int().nonnegative(),
  }),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
  lastLoginAt: isoDateSchema,
});

export type UserDoc = z.infer<typeof userDocSchema>;

export const projectSourceTypeSchema = z.enum([
  'template',
  'blank',
  'builder',
  'zip',
  'github',
  'ai',
]);
export const projectFrameworkSchema = z.enum(['static', 'react', 'next-export', 'vite']);
export const projectStatusSchema = z.enum([
  'draft',
  'building',
  'live',
  'failed',
  'paused',
  'deleting',
]);

export const githubRepoConfigSchema = z.object({
  owner: z.string().min(1),
  repo: z.string().min(1),
  branch: z.string().min(1).default('main'),
  rootDir: z.string().default('/'),
  autoDeploy: z.boolean().default(false),
  lastSyncedSha: z.string().nullable().default(null),
});

export const builderStateSchema = builderDocumentSchema;

export const projectDocSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  slug: slugSchema,
  description: z.string().max(300).default(''),
  sourceType: projectSourceTypeSchema,
  framework: projectFrameworkSchema.default('static'),
  templateId: z.string().nullable(),
  githubRepo: githubRepoConfigSchema.nullable(),
  builderState: builderStateSchema.nullable(),
  aiBlueprint: aiProjectBlueprintSchema.nullable().default(null),
  websiteBlueprint: z.record(z.string(), z.unknown()).nullable().optional(),
  appArchitecture: z.record(z.string(), z.unknown()).nullable().optional(),
  verificationReport: z.record(z.string(), z.unknown()).nullable().optional(),
  activeDeploymentId: z.string().nullable(),
  latestDeploymentId: z.string().nullable(),
  status: projectStatusSchema,
  liveUrl: z.string().min(1),
  thumbnailUrl: z.string().url().nullable(),
  totalBytes: z.number().int().nonnegative().default(0),
  deletingStartedAt: isoDateSchema.nullable().optional().default(null),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
  publishedAt: isoDateSchema.nullable(),
});

export type ProjectDoc = z.infer<typeof projectDocSchema>;

export const slugReservationSchema = z.object({
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  createdAt: isoDateSchema,
});

export type SlugReservationDoc = z.infer<typeof slugReservationSchema>;

export const deploymentStatusSchema = z.enum([
  'queued',
  'building',
  'uploading',
  'live',
  'ready',
  'failed',
  'superseded',
  'cancelled',
]);

export const buildJobStateSchema = z.enum([
  'QUEUED',
  'PROCESSING',
  'BUILDING',
  'VALIDATING',
  'DEPLOYING',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
]);

export type BuildJobState = z.infer<typeof buildJobStateSchema>;

export type DeploymentStatus = z.infer<typeof deploymentStatusSchema>;

export const buildJobTypeSchema = z.enum(['deploy', 'ai_generate', 'backup', 'cleanup']);
export type BuildJobType = z.infer<typeof buildJobTypeSchema>;

export const deploymentLogEntrySchema = z.object({
  ts: isoDateSchema,
  level: z.enum(['info', 'warn', 'error']),
  message: z.string(),
});

export const deploymentDocSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  version: z.number().int().positive(),
  sourceType: projectSourceTypeSchema,
  commitSha: z.string().nullable(),
  commitMessage: z.string().nullable(),
  status: deploymentStatusSchema,
  jobId: z.string().nullable().optional(),
  jobState: buildJobStateSchema.optional(),
  storagePrefix: z.string().min(1),
  storageBackend: z.enum(['gcs', 'firestore', 's3']).optional(),
  entryFile: z.string().min(1).default('index.html'),
  fileCount: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  buildDurationMs: z.number().int().nonnegative().nullable(),
  logs: z.array(deploymentLogEntrySchema),
  errorMessage: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: isoDateSchema,
  finishedAt: isoDateSchema.nullable(),
});

export type DeploymentDoc = z.infer<typeof deploymentDocSchema>;

export const buildJobDocSchema = z.object({
  id: z.string().min(1),
  type: buildJobTypeSchema.default('deploy'),
  projectId: z.string().min(1),
  deploymentId: z.string().nullable().default(null),
  ownerId: z.string().min(1),
  state: buildJobStateSchema.default('QUEUED'),
  attemptCount: z.number().int().nonnegative().default(0),
  maxAttempts: z.number().int().positive().default(3),
  idempotencyKey: z.string().min(1),
  cancelRequested: z.boolean().default(false),
  workerId: z.string().nullable().default(null),
  leaseExpiresAt: isoDateSchema.nullable().default(null),
  errorMessage: z.string().nullable().default(null),
  deadLetter: z.boolean().default(false),
  deadLetterReason: z.string().nullable().default(null),
  logs: z.array(deploymentLogEntrySchema).default([]),
  payload: z.record(z.string(), z.unknown()).default({}),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
  startedAt: isoDateSchema.nullable().default(null),
  finishedAt: isoDateSchema.nullable().default(null),
});

export type BuildJobDoc = z.infer<typeof buildJobDocSchema>;

export const fileDocSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  deploymentId: z.string().nullable(),
  ownerId: z.string().min(1),
  path: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string().min(1),
  storagePath: z.string().min(1),
  storageBackend: z.enum(['gcs', 'firestore', 's3']).optional(),
  publicUrl: z.string().url().nullable(),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
});

export type FileDoc = z.infer<typeof fileDocSchema>;

export const domainTypeSchema = z.enum(['subdomain', 'custom']);
export const domainVerificationStatusSchema = z.enum(['pending', 'verified', 'failed']);
export const sslStatusSchema = z.enum(['pending', 'active', 'error']);

export const domainDocSchema = z.object({
  id: z.string().trim().toLowerCase().min(1),
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  type: domainTypeSchema,
  slug: slugSchema.nullable(),
  verificationStatus: domainVerificationStatusSchema,
  verificationToken: z.string().min(1),
  dnsTarget: z.string().min(1),
  sslStatus: sslStatusSchema,
  isPrimary: z.boolean(),
  lastCheckedAt: isoDateSchema.nullable(),
  verifiedAt: isoDateSchema.nullable(),
  createdAt: isoDateSchema,
});

export type DomainDoc = z.infer<typeof domainDocSchema>;

export const analyticsDocSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pageviews: z.number().int().nonnegative(),
  uniqueVisitors: z.number().int().nonnegative(),
  bandwidthBytes: z.number().int().nonnegative(),
  paths: z.record(z.string(), z.number().int().nonnegative()),
  referrers: z.record(z.string(), z.number().int().nonnegative()),
  countries: z.record(z.string(), z.number().int().nonnegative()).default({}),
  browsers: z.record(z.string(), z.number().int().nonnegative()).default({}),
  hourly: z.record(z.string(), z.number().int().nonnegative()).default({}),
  devices: z.object({
    desktop: z.number().int().nonnegative(),
    mobile: z.number().int().nonnegative(),
    tablet: z.number().int().nonnegative(),
  }),
  visitorHashes: z.array(z.string()).default([]),
  activeVisitors: z.record(z.string(), z.number().nonnegative()).default({}),
  updatedAt: isoDateSchema,
});

export type AnalyticsDoc = z.infer<typeof analyticsDocSchema>;

export const envVarTargetSchema = z.enum(['production', 'preview', 'all']);

export const projectEnvVarSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  key: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Z_][A-Z0-9_]*$/, 'Use UPPER_SNAKE_CASE letters, numbers, and underscores'),
  encryptedValue: z.string().min(1),
  iv: z.string().min(1),
  authTag: z.string().min(1),
  maskedPreview: z.string().min(1),
  target: envVarTargetSchema.default('all'),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema,
});

export type ProjectEnvVarDoc = z.infer<typeof projectEnvVarSchema>;

export const apiKeyScopeSchema = z.enum(['read', 'deploy', 'full']);

export const apiKeyDocSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  prefix: z.string().min(4),
  tokenHash: z.string().min(16),
  scope: apiKeyScopeSchema.default('deploy'),
  lastUsedAt: isoDateSchema.nullable().default(null),
  createdAt: isoDateSchema,
});

export type ApiKeyDoc = z.infer<typeof apiKeyDocSchema>;

export const notificationTypeSchema = z.enum([
  'deploy_live',
  'deploy_failed',
  'domain_verified',
  'billing',
  'security',
  'system',
]);

export const notificationDocSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  type: notificationTypeSchema,
  title: z.string().min(1).max(120),
  message: z.string().min(1).max(300),
  href: z.string().nullable().default(null),
  read: z.boolean().default(false),
  createdAt: isoDateSchema,
});

export type NotificationDoc = z.infer<typeof notificationDocSchema>;

export const activityResourceTypeSchema = z.enum([
  'project',
  'deployment',
  'domain',
  'billing',
  'api_key',
  'account',
]);

export const activityLogDocSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  action: z.string().min(1).max(80),
  resourceType: activityResourceTypeSchema,
  resourceName: z.string().min(1).max(120),
  details: z.string().max(300).default(''),
  createdAt: isoDateSchema,
});

export type ActivityLogDoc = z.infer<typeof activityLogDocSchema>;

export const formSubmissionDocSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
  ownerId: z.string().min(1),
  slug: z.string().min(1),
  formType: z.enum(['contact', 'reservation']),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  message: z.string().trim().max(2000).default(''),
  reservationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  guests: z.number().int().min(1).max(20).nullable().default(null),
  recipientEmail: z.string().trim().max(180).nullable().default(null),
  pagePath: z.string().trim().max(240).default('/'),
  status: z.enum(['pending_review', 'reviewed', 'archived']).default('pending_review'),
  createdAt: isoDateSchema,
  updatedAt: isoDateSchema.optional(),
});

export type FormSubmissionDoc = z.infer<typeof formSubmissionDocSchema>;
