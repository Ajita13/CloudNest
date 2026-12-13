import { z } from 'zod';

export const APP_ARCHETYPES = [
  'editorial_showcase',
  'storefront_checkout',
  'management_workspace',
  'booking_scheduler',
  'lms_classroom',
  'assessment_exam',
  'messaging_chat',
  'custom_app',
] as const;

export const appArchetypeSchema = z.enum(APP_ARCHETYPES);
export type AppArchetype = z.infer<typeof appArchetypeSchema>;

export const BLUEPRINT_IDENTIFIER_REGEX = /^[a-z][a-z0-9_]{1,39}$/;

/** Lowercase role and collection names blocked from anonymous public self-registration. */
export const PRIVILEGED_ROLE_NAMES = new Set([
  'admin',
  'superadmin',
  'super_admin',
  'root',
  'owner',
  'staff',
  'doctor',
  'teacher',
  'instructor',
  'librarian',
  'manager',
  'moderator',
  'receptionist',
  'hr',
  'pharmacist',
  'cashier',
]);

/** Server-managed record metadata keys that blueprints cannot declare or overwrite. */
export const RESERVED_RECORD_FIELDS = new Set(['id', 'ownerId', 'createdAt', 'updatedAt']);

/**
 * Strict allowlist of non-privileged roles permitted for public self-registration.
 * Important: Step 1 schema validation is defense-in-depth at blueprint creation time;
 * Step 2 runtime APIs MUST independently enforce server-controlled role assignment and RBAC.
 */
export const SAFE_PUBLIC_SIGNUP_ROLES = new Set([
  'customer',
  'patient',
  'student',
  'candidate',
  'reader',
  'member',
  'client',
  'user',
  'viewer',
  'guest',
]);

export const blueprintRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      BLUEPRINT_IDENTIFIER_REGEX,
      'Role name must start with a letter and use 2-40 lowercase letters, numbers, or underscores.',
    ),
  label: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).default(''),
  isPrivileged: z.boolean().default(false),
});

export type BlueprintRole = z.infer<typeof blueprintRoleSchema>;

export const blueprintFieldTypeSchema = z.enum([
  'string',
  'text',
  'number',
  'boolean',
  'enum',
  'date',
  'email',
  'url',
]);

export const blueprintFieldSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(
        /^[a-zA-Z][a-zA-Z0-9_]{1,39}$/,
        'Field name must start with a letter and use 2-40 alphanumeric or underscore characters.',
      ),
    type: blueprintFieldTypeSchema,
    label: z.string().trim().min(1).max(60).optional(),
    required: z.boolean().default(false),
    maxLength: z.number().int().min(1).max(5000).default(500),
    enumValues: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  })
  .superRefine((field, ctx) => {
    if (RESERVED_RECORD_FIELDS.has(field.name)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Field "${field.name}" is reserved and managed automatically by CloudNest runtime.`,
      });
    }
    if (field.type === 'enum' && (!field.enumValues || field.enumValues.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Enum field "${field.name}" must specify at least one allowed option.`,
      });
    }
  });

export type BlueprintField = z.infer<typeof blueprintFieldSchema>;

function validateSeedRecordValue(field: BlueprintField, val: unknown): string | null {
  if (val === undefined) {
    return `Field "${field.name}" cannot be undefined.`;
  }
  if (val === null) {
    return `Field "${field.name}" cannot be null.`;
  }
  if (Array.isArray(val)) {
    return `Field "${field.name}" cannot be an array.`;
  }
  if (typeof val === 'object') {
    return `Field "${field.name}" cannot be a nested object.`;
  }

  switch (field.type) {
    case 'number':
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return `Field "${field.name}" must be a finite number.`;
      }
      return null;

    case 'boolean':
      if (typeof val !== 'boolean') {
        return `Field "${field.name}" must be a boolean.`;
      }
      return null;

    case 'enum':
      if (typeof val !== 'string' || !field.enumValues?.includes(val)) {
        return `Field "${field.name}" must be one of: ${(field.enumValues ?? []).join(', ')}.`;
      }
      if (val.length > field.maxLength) {
        return `Field "${field.name}" exceeds maxLength of ${field.maxLength}.`;
      }
      return null;

    case 'email':
      if (typeof val !== 'string' || val.length > field.maxLength) {
        return `Field "${field.name}" must be a string within ${field.maxLength} characters.`;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        return `Field "${field.name}" must be a valid email address.`;
      }
      return null;

    case 'url':
      if (typeof val !== 'string' || val.length > field.maxLength) {
        return `Field "${field.name}" must be a string within ${field.maxLength} characters.`;
      }
      if (!/^(https?:\/\/|\/(?!\/))/i.test(val)) {
        return `Field "${field.name}" must be an http(s) or non-protocol-relative root path URL.`;
      }
      return null;

    case 'date':
      if (typeof val !== 'string' || val.length > field.maxLength) {
        return `Field "${field.name}" must be a date string within ${field.maxLength} characters.`;
      }
      if (Number.isNaN(Date.parse(val))) {
        return `Field "${field.name}" must be a valid date string.`;
      }
      return null;

    case 'string':
    case 'text':
    default:
      if (typeof val !== 'string') {
        return `Field "${field.name}" must be a string.`;
      }
      if (field.required && val.trim().length === 0) {
        return `Required field "${field.name}" cannot be empty.`;
      }
      if (val.length > field.maxLength) {
        return `Field "${field.name}" exceeds maxLength of ${field.maxLength}.`;
      }
      return null;
  }
}

export const collectionReadPolicySchema = z.enum(['public', 'authenticated', 'ownerOnly', 'roles']);

export const blueprintCollectionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        BLUEPRINT_IDENTIFIER_REGEX,
        'Collection name must start with a letter and use 2-40 lowercase letters, numbers, or underscores.',
      ),
    label: z.string().trim().min(1).max(60),
    fields: z.array(blueprintFieldSchema).min(1).max(25),
    readPolicy: collectionReadPolicySchema,
    readRoles: z.array(z.string().trim().toLowerCase()).max(15).default([]),
    createRoles: z.array(z.string().trim().toLowerCase()).max(15).default([]),
    updateRoles: z.array(z.string().trim().toLowerCase()).max(15).default([]),
    deleteRoles: z.array(z.string().trim().toLowerCase()).max(15).default([]),
    allowOwnerUpdate: z.boolean().default(false),
    allowOwnerDelete: z.boolean().default(false),
    maxRecords: z.number().int().min(1).max(500).default(250),
    seedRecords: z.array(z.record(z.string(), z.unknown())).max(25).default([]),
  })
  .superRefine((col, ctx) => {
    if (col.updateRoles.includes('public')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Collection "${col.name}" cannot allow anonymous public updates.`,
      });
    }
    if (col.deleteRoles.includes('public')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Collection "${col.name}" cannot allow anonymous public deletes.`,
      });
    }
    if (col.readPolicy === 'roles' && col.readRoles.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Collection "${col.name}" uses role-based reads and must declare at least one readRole.`,
      });
    }
    const fieldMap = new Map<string, BlueprintField>();
    for (const field of col.fields) {
      if (fieldMap.has(field.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Collection "${col.name}" has duplicate field "${field.name}".`,
        });
      }
      fieldMap.set(field.name, field);
    }

    col.seedRecords.forEach((record, idx) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Collection "${col.name}" seedRecords[${idx}] must be a plain record object.`,
        });
        return;
      }

      for (const [key, val] of Object.entries(record)) {
        if (RESERVED_RECORD_FIELDS.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" seedRecords[${idx}] cannot set reserved field "${key}".`,
          });
          continue;
        }
        const fieldDef = fieldMap.get(key);
        if (!fieldDef) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" seedRecords[${idx}] contains undeclared field "${key}".`,
          });
          continue;
        }
        const valueError = validateSeedRecordValue(fieldDef, val);
        if (valueError) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" seedRecords[${idx}]: ${valueError}`,
          });
        }
      }

      for (const field of col.fields) {
        if (field.required && !Object.prototype.hasOwnProperty.call(record, field.name)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" seedRecords[${idx}] is missing required field "${field.name}".`,
          });
        }
      }
    });
  });

export type BlueprintCollection = z.infer<typeof blueprintCollectionSchema>;

export const blueprintPageSchema = z.object({
  id: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(80),
  path: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(
      /^\/[a-z0-9-/]*$/,
      'Blueprint page paths must start with / and use lowercase URL chars.',
    ),
  purpose: z.string().trim().max(240).default(''),
  primaryCollections: z.array(z.string().trim().toLowerCase()).max(10).default([]),
});

export type BlueprintPage = z.infer<typeof blueprintPageSchema>;

export const blueprintThemeSchema = z.object({
  mode: z.enum(['dark', 'light']).default('dark'),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{3,8}$/)
    .default('#E5142B'),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{3,8}$/)
    .default('#C20F23'),
  backgroundColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{3,8}$/)
    .default('#0B0B0E'),
  surfaceColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{3,8}$/)
    .default('#101014'),
  textColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{3,8}$/)
    .default('#FFFFFF'),
});

export const blueprintAuthConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    publicSignupRole: z.string().trim().toLowerCase().nullable().default(null),
    roles: z.array(blueprintRoleSchema).max(12).default([]),
  })
  .superRefine((auth, ctx) => {
    const seenRoles = new Set<string>();
    for (const role of auth.roles) {
      if (seenRoles.has(role.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate role "${role.name}" declared in auth config.`,
        });
      }
      seenRoles.add(role.name);
    }

    if (auth.publicSignupRole) {
      if (
        !SAFE_PUBLIC_SIGNUP_ROLES.has(auth.publicSignupRole) ||
        PRIVILEGED_ROLE_NAMES.has(auth.publicSignupRole)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Privilege escalation blocked: "${auth.publicSignupRole}" is not in SAFE_PUBLIC_SIGNUP_ROLES and cannot be used as publicSignupRole.`,
        });
      }
      const matched = auth.roles.find((r) => r.name === auth.publicSignupRole);
      if (!matched) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `publicSignupRole "${auth.publicSignupRole}" must be declared in roles.`,
        });
      } else if (matched.isPrivileged) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Privilege escalation blocked: privileged role "${auth.publicSignupRole}" cannot be self-assigned on signup.`,
        });
      }
    }
  });

export const aiProjectBlueprintSchema = z
  .object({
    version: z.literal(1).default(1),
    title: z.string().trim().min(2).max(100),
    summary: z.string().trim().min(5).max(500),
    archetype: appArchetypeSchema,
    auth: blueprintAuthConfigSchema,
    collections: z.array(blueprintCollectionSchema).max(15).default([]),
    pages: z.array(blueprintPageSchema).min(1).max(12),
    theme: blueprintThemeSchema,
    features: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
  })
  .superRefine((bp, ctx) => {
    const declaredRoles = new Set(bp.auth.roles.map((r) => r.name));
    const collectionNames = new Set<string>();

    for (const col of bp.collections) {
      if (collectionNames.has(col.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate collection "${col.name}" in blueprint.`,
        });
      }
      collectionNames.add(col.name);

      for (const roleRef of col.readRoles) {
        if (!declaredRoles.has(roleRef)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" references undeclared readRole "${roleRef}".`,
          });
        }
      }
      for (const roleRef of col.createRoles) {
        if (roleRef !== 'public' && !declaredRoles.has(roleRef)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" references undeclared createRole "${roleRef}".`,
          });
        }
      }
      for (const roleRef of [...col.updateRoles, ...col.deleteRoles]) {
        if (!declaredRoles.has(roleRef)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Collection "${col.name}" references undeclared role "${roleRef}".`,
          });
        }
      }
    }

    for (const page of bp.pages) {
      for (const colRef of page.primaryCollections) {
        if (!collectionNames.has(colRef)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Page "${page.title}" references undeclared collection "${colRef}".`,
          });
        }
      }
    }
  });

export type AiProjectBlueprint = z.infer<typeof aiProjectBlueprintSchema>;
