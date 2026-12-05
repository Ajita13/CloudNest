import { z } from 'zod';
import { builderDocumentSchema } from '@/lib/builder/types';
import { slugSchema } from '@/lib/schemas/firestore';

export const TEMPLATE_CATEGORIES = [
  'Portfolio',
  'Landing Page',
  'Blog',
  'Restaurant',
  'Agency',
  'E-commerce',
  'Resume',
  'Startup',
  'Photography',
  'Docs',
] as const;

export const templateCategorySchema = z.enum(TEMPLATE_CATEGORIES);
export type TemplateCategory = z.infer<typeof templateCategorySchema>;

export const templateDocSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  category: templateCategorySchema,
  description: z.string().max(300),
  tags: z.array(z.string()).default([]),
  previewImageUrl: z.string().min(1),
  storagePrefix: z.string().min(1),
  filePaths: z.array(z.string()),
  builderState: builderDocumentSchema,
  featured: z.boolean().default(false),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type TemplateDoc = z.infer<typeof templateDocSchema>;

export const cloneTemplateInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters')
    .max(80, 'Project name must be 80 characters or fewer'),
  slug: slugSchema,
  deployImmediately: z.boolean().default(false),
});

export type CloneTemplateInput = z.infer<typeof cloneTemplateInputSchema>;
