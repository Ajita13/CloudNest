import { z } from 'zod';

export const WEBSITE_CATEGORIES = [
  'portfolio',
  'restaurant',
  'ecommerce',
  'education',
  'healthcare',
  'travel',
  'business',
  'saas',
  'event',
  'photography',
  'personal',
  'general',
] as const;

export type WebsiteCategory = (typeof WEBSITE_CATEGORIES)[number];

export const websiteCategorySchema = z.enum(WEBSITE_CATEGORIES);

export const websiteBlueprintSchema = z.object({
  version: z.literal(1).default(1),
  category: websiteCategorySchema,
  purpose: z.string().trim().min(5).max(300),
  targetAudience: z.string().trim().min(3).max(200),
  navigation: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(32),
        href: z.string().trim().min(1).max(120),
      }),
    )
    .min(2)
    .max(10),
  pages: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        path: z.string().trim().min(1).max(80),
        purpose: z.string().trim().min(3).max(200),
        sections: z.array(z.string().trim().min(1).max(60)).min(1).max(16),
      }),
    )
    .min(1)
    .max(6),
  sections: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        type: z.string().trim().min(1).max(40),
        title: z.string().trim().min(1).max(100),
        summary: z.string().trim().min(3).max(240),
        interactiveElements: z.array(z.string().trim().min(1).max(80)).default([]),
      }),
    )
    .min(4)
    .max(16),
  components: z.array(z.string().trim().min(1).max(60)).min(3).max(20),
  designSystem: z.object({
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    surfaceColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    mode: z.enum(['dark', 'light']),
    fontFamily: z.enum(['inter', 'plus-jakarta', 'mono']),
    borderRadius: z.enum(['md', 'xl', '2xl']),
    layoutTone: z.string().trim().min(3).max(120),
  }),
  responsiveBehavior: z.string().trim().min(5).max(240),
  functionalRequirements: z.array(z.string().trim().min(2).max(140)).min(1).max(16),
  requiredAssets: z.array(z.string().trim().min(2).max(160)).min(1).max(16),
  formsAndInteractions: z.object({
    formMode: z.enum(['contact', 'reservation']),
    submitEndpoint: z.string().trim().min(1).default('/api/forms/submit'),
    demoNotice: z.string().trim().max(240).default(''),
    interactions: z.array(z.string().trim().min(2).max(100)).min(1).max(12),
  }),
});

export type WebsiteBlueprint = z.infer<typeof websiteBlueprintSchema>;

export const aiSiteGenerationOptionsSchema = z.object({
  category: z
    .union([z.literal('auto'), websiteCategorySchema])
    .optional()
    .default('auto'),
  requiredPages: z.array(z.string().trim().min(1).max(32)).max(6).optional().default([]),
  requiredFunctionality: z.array(z.string().trim().min(1).max(60)).max(10).optional().default([]),
  designPreference: z.string().trim().max(120).optional().default(''),
  preferredPrimaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  preferredMode: z.enum(['auto', 'dark', 'light']).optional().default('auto'),
  additionalInstructions: z.string().trim().max(600).optional().default(''),
});

export type AiSiteGenerationOptions = z.infer<typeof aiSiteGenerationOptionsSchema>;
