import { z } from 'zod';

export const builderBlockTypeSchema = z.enum([
  'navbar',
  'hero',
  'features',
  'pricing',
  'gallery',
  'testimonials',
  'contact',
  'footer',
  'text',
  'image',
  'button',
  'section',
  'app_portal',
]);

export type BuilderBlockType = z.infer<typeof builderBlockTypeSchema>;

export const builderBlockStyleSchema = z.object({
  backgroundColor: z.string().default(''),
  textColor: z.string().default(''),
  accentColor: z.string().default(''),
  paddingY: z.enum(['sm', 'md', 'lg']).default('md'),
  textAlign: z.enum(['left', 'center', 'right']).default('left'),
  animation: z.enum(['none', 'fade-up', 'zoom-in']).default('fade-up'),
});

export type BuilderBlockStyle = z.infer<typeof builderBlockStyleSchema>;

export const builderBlockSchema = z.object({
  id: z.string().min(1),
  type: builderBlockTypeSchema,
  props: z.record(z.string(), z.unknown()),
  style: builderBlockStyleSchema.default({
    backgroundColor: '',
    textColor: '',
    accentColor: '',
    paddingY: 'md',
    textAlign: 'left',
    animation: 'fade-up',
  }),
});

export type BuilderBlock = z.infer<typeof builderBlockSchema>;

export const builderPageSeoSchema = z.object({
  title: z.string().max(100).default(''),
  description: z.string().max(240).default(''),
  ogImageUrl: z.string().max(500).default(''),
});

export type BuilderPageSeo = z.infer<typeof builderPageSeoSchema>;

export const builderPageSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  path: z
    .string()
    .trim()
    .min(1)
    .regex(/^\/[a-z0-9-/]*$/, 'Path must start with / and use lowercase letters, numbers, or -'),
  seo: builderPageSeoSchema,
  blocks: z.array(builderBlockSchema),
});

export type BuilderPage = z.infer<typeof builderPageSchema>;

export const builderThemeSchema = z.object({
  primaryColor: z.string().default('#3B82F6'),
  accentColor: z.string().default('#8B5CF6'),
  backgroundColor: z.string().default('#06091A'),
  surfaceColor: z.string().default('#0F172A'),
  textColor: z.string().default('#F8FAFC'),
  fontFamily: z.enum(['inter', 'plus-jakarta', 'mono']).default('inter'),
  borderRadius: z.enum(['md', 'xl', '2xl']).default('2xl'),
  mode: z.enum(['dark', 'light']).default('dark'),
});

export type BuilderTheme = z.infer<typeof builderThemeSchema>;

export const builderDocumentSchema = z.object({
  version: z.literal(1).default(1),
  theme: builderThemeSchema,
  pages: z.array(builderPageSchema).min(1),
});

export type BuilderDocument = z.infer<typeof builderDocumentSchema>;
