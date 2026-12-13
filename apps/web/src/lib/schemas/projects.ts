import { z } from 'zod';
import { aiProjectBlueprintSchema } from '@/lib/ai/blueprint-schema';
import { aiSiteGenerationOptionsSchema } from '@/lib/ai/website-blueprint';
import {
  githubRepoConfigSchema,
  projectFrameworkSchema,
  projectSourceTypeSchema,
  slugSchema,
} from '@/lib/schemas/firestore';

export const createProjectInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Project name must be at least 2 characters')
    .max(80, 'Project name must be 80 characters or fewer'),
  slug: slugSchema,
  description: z.string().trim().max(300).default(''),
  sourceType: projectSourceTypeSchema,
  framework: projectFrameworkSchema.default('static'),
  templateId: z.string().trim().min(1).nullable().default(null),
  aiPrompt: z.string().trim().max(1000).optional(),
  aiOptions: aiSiteGenerationOptionsSchema.optional(),
  aiBlueprint: aiProjectBlueprintSchema.nullable().optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectInputSchema>;

export const updateProjectInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(80, 'Project name must be 80 characters or fewer')
      .optional(),
    description: z.string().trim().max(300).optional(),
    framework: projectFrameworkSchema.optional(),
    githubRepo: githubRepoConfigSchema.nullable().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.framework !== undefined ||
      data.githubRepo !== undefined,
    {
      message: 'At least one field must be provided to update.',
    },
  );

export type UpdateProjectInput = z.infer<typeof updateProjectInputSchema>;

export const slugCheckQuerySchema = z.object({
  slug: slugSchema,
});
