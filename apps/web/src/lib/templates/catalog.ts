import { compileBuilderToFiles } from '@/lib/builder/compiler';
import type { BuilderBlock, BuilderDocument, BuilderTheme } from '@/lib/builder/types';
import type { TemplateCategory } from '@/lib/schemas/templates';

export interface BuiltInTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  tags: string[];
  featured: boolean;
  accentPrimary: string;
  accentSecondary: string;
  builderState: BuilderDocument;
}

const DEFAULT_STYLE = {
  backgroundColor: '',
  textColor: '',
  accentColor: '',
  paddingY: 'md' as const,
  textAlign: 'left' as const,
  animation: 'fade-up' as const,
};

function makeTheme(overrides: Partial<BuilderTheme>): BuilderTheme {
  return {
    primaryColor: '#3B82F6',
    accentColor: '#8B5CF6',
    backgroundColor: '#06091A',
    surfaceColor: '#0F172A',
    textColor: '#F8FAFC',
    fontFamily: 'inter',
    borderRadius: '2xl',
    mode: 'dark',
    ...overrides,
  };
}

function b(
  id: string,
  type: BuilderBlock['type'],
  props: Record<string, unknown>,
  styleOverrides: Partial<BuilderBlock['style']> = {},
): BuilderBlock {
  return {
    id,
    type,
    props,
    style: { ...DEFAULT_STYLE, ...styleOverrides },
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Generates a crisp SVG preview card artwork for each template (also stored in Firebase Storage). */
export function buildTemplatePreviewSvg(template: BuiltInTemplate): string {
  const c1 = template.accentPrimary;
  const c2 = template.accentSecondary;
  const bg = template.builderState.theme.backgroundColor;
  const surface = template.builderState.theme.surfaceColor;
  const text = template.builderState.theme.textColor;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="100%" stop-color="${c2}" />
    </linearGradient>
    <radialGradient id="glow" cx="25%" cy="15%" r="65%">
      <stop offset="0%" stop-color="${c1}" stop-opacity="0.32" />
      <stop offset="100%" stop-color="${bg}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="800" height="500" fill="${bg}" />
  <rect width="800" height="500" fill="url(#glow)" />
  <rect x="28" y="24" width="744" height="452" rx="22" fill="${surface}" stroke="${c1}" stroke-opacity="0.28" stroke-width="1.5" />
  <circle cx="58" cy="52" r="6" fill="#FB7185" />
  <circle cx="78" cy="52" r="6" fill="#FBBF24" />
  <circle cx="98" cy="52" r="6" fill="#34D399" />
  <rect x="260" y="40" width="280" height="24" rx="12" fill="${bg}" opacity="0.7" />
  <rect x="64" y="102" width="128" height="26" rx="13" fill="url(#g)" opacity="0.22" />
  <text x="82" y="119" font-family="Inter,system-ui,sans-serif" font-size="12" font-weight="700" fill="${c1}">${escapeXml(template.category.toUpperCase())}</text>
  <text x="64" y="176" font-family="Plus Jakarta Sans,Inter,system-ui,sans-serif" font-size="34" font-weight="800" fill="${text}">${escapeXml(template.name)}</text>
  <rect x="64" y="198" width="430" height="10" rx="5" fill="${text}" opacity="0.25" />
  <rect x="64" y="218" width="320" height="10" rx="5" fill="${text}" opacity="0.16" />
  <rect x="64" y="252" width="142" height="38" rx="14" fill="url(#g)" />
  <rect x="220" y="252" width="128" height="38" rx="14" fill="none" stroke="${c1}" stroke-opacity="0.45" />
  <rect x="64" y="324" width="212" height="118" rx="16" fill="${bg}" stroke="${c1}" stroke-opacity="0.22" />
  <rect x="294" y="324" width="212" height="118" rx="16" fill="${bg}" stroke="${c2}" stroke-opacity="0.22" />
  <rect x="524" y="324" width="212" height="118" rx="16" fill="${bg}" stroke="${c1}" stroke-opacity="0.22" />
  <rect x="84" y="346" width="84" height="10" rx="5" fill="url(#g)" />
  <rect x="314" y="346" width="96" height="10" rx="5" fill="url(#g)" />
  <rect x="544" y="346" width="76" height="10" rx="5" fill="url(#g)" />
</svg>`;
}

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'monolith-portfolio',
    name: 'Monolith Developer Portfolio',
    category: 'Portfolio',
    description:
      'Clean engineering portfolio with hero intro, featured case studies, testimonials, and contact card.',
    tags: ['Dark', 'Engineer', 'Projects'],
    featured: true,
    accentPrimary: '#3B82F6',
    accentSecondary: '#8B5CF6',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#3B82F6',
        accentColor: '#8B5CF6',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Alex Rivera — Staff Product Engineer',
            description:
              'Portfolio of Alex Rivera: systems architecture, web apps, and open-source work.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'alex.dev',
                links: [
                  { label: 'Work', href: '#features' },
                  { label: 'Testimonials', href: '#testimonials' },
                  { label: 'Contact', href: '#contact' },
                ],
                ctaLabel: 'Hire Me',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Available for Q1 Advisory',
                headline: 'Designing resilient web systems with craft.',
                subtext:
                  'Staff engineer building high-throughput developer platforms and tactile interfaces.',
                primaryLabel: 'View Selected Work',
                primaryHref: '#features',
                secondaryLabel: 'Get in Touch',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('feat_1', 'features', {
              heading: 'Selected Case Studies',
              subheading: 'Recent architecture and front-end engineering engagements.',
              items: [
                {
                  title: 'CloudNest Edge Router',
                  description: 'Zero-cold-start hostname rewrite layer serving 12M req/day.',
                },
                {
                  title: 'Pulse Telemetry SDK',
                  description: 'Sub-2KB privacy-safe browser beacon with daily rollups.',
                },
                {
                  title: 'Atelier Design System',
                  description: 'Accessible Radix + Tailwind token kit across 14 apps.',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Let’s build together',
                subtext: 'Tell me about your product timeline and engineering goals.',
                buttonLabel: 'Send Inquiry',
                recipientEmail: 'alex@example.com',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'alex.dev',
                copyright: '© 2026 Alex Rivera. Hosted on CloudNest.',
                links: [
                  { label: 'GitHub', href: '#features' },
                  { label: 'Contact', href: '#contact' },
                ],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'nebula-saas-landing',
    name: 'Nebula SaaS Landing',
    category: 'Landing Page',
    description:
      'High-converting SaaS marketing page with gradient hero, feature grid, pricing tiers, and FAQ.',
    tags: ['SaaS', 'Conversion', 'Pricing'],
    featured: true,
    accentPrimary: '#6366F1',
    accentSecondary: '#06B6D4',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#6366F1',
        accentColor: '#06B6D4',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Nebula — Ship Cloud Workflows Faster',
            description: 'Automate deployments, preview branches, and monitor traffic with Nebula.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Nebula',
                links: [
                  { label: 'Features', href: '#features' },
                  { label: 'Pricing', href: '#pricing' },
                ],
                ctaLabel: 'Start Free',
                ctaHref: '#pricing',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Nebula v3.0 Released',
                headline: 'Automate your cloud pipeline in minutes.',
                subtext:
                  'One unified platform for preview environments, edge routing, and real-time metrics.',
                primaryLabel: 'Start 14-Day Trial',
                primaryHref: '#pricing',
                secondaryLabel: 'See Features',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('feat_1', 'features', {
              heading: 'Built for modern product teams',
              subheading: 'Everything you need from commit to global edge.',
              items: [
                {
                  title: 'Instant Previews',
                  description: 'Every pull request gets its own isolated URL.',
                },
                {
                  title: 'Zero-Downtime Rollbacks',
                  description: 'Promote any historical build in 200ms.',
                },
                {
                  title: 'Built-In Telemetry',
                  description: 'Track Core Web Vitals and traffic without third-party bloat.',
                },
              ],
            }),
            b('price_1', 'pricing', {
              heading: 'Simple, predictable pricing',
              subheading: 'Start free and upgrade as your team scales.',
              tiers: [
                {
                  name: 'Hobby',
                  price: '$0',
                  description: 'Personal side projects',
                  ctaLabel: 'Get Started',
                  featured: false,
                },
                {
                  name: 'Pro',
                  price: '$19',
                  description: 'For shipping founders',
                  ctaLabel: 'Start Pro',
                  featured: true,
                },
                {
                  name: 'Team',
                  price: '$49',
                  description: 'Shared cloud workspaces',
                  ctaLabel: 'Contact Sales',
                  featured: false,
                },
              ],
            }),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Nebula',
                copyright: '© 2026 Nebula Cloud Inc.',
                links: [
                  { label: 'Privacy', href: '#features' },
                  { label: 'Terms', href: '#pricing' },
                ],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'signal-tech-blog',
    name: 'Signal Editorial Blog',
    category: 'Blog',
    description:
      'Focused long-form publication template with featured essay hero, article cards, and newsletter form.',
    tags: ['Writing', 'Newsletter', 'Editorial'],
    featured: false,
    accentPrimary: '#8B5CF6',
    accentSecondary: '#EC4899',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#8B5CF6',
        accentColor: '#EC4899',
        backgroundColor: '#090915',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Signal Journal — Essays on Software & Design',
            description:
              'Weekly deep-dives on distributed systems, typography, and developer tools.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Signal.',
                links: [
                  { label: 'Essays', href: '#features' },
                  { label: 'Subscribe', href: '#contact' },
                ],
                ctaLabel: 'Subscribe',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Issue #42 • Featured Essay',
                headline: 'Why Local-First Software Feels Instant.',
                subtext:
                  'Exploring optimistic UI, CRDTs, and edge caches for modern web applications.',
                primaryLabel: 'Read Latest Issue',
                primaryHref: '#features',
                secondaryLabel: 'Join 8,400 Readers',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'left' },
            ),
            b('feat_1', 'features', {
              heading: 'Recent Articles',
              subheading: 'Archive highlights from the past month.',
              items: [
                {
                  title: 'Designing Calm Interfaces',
                  description: '6 min read • How subtle contrast beats noisy gradients.',
                },
                {
                  title: 'Zero-Config Edge Routing',
                  description: '9 min read • Mapping wildcard subdomains cleanly.',
                },
                {
                  title: 'Type-Safe Data Contracts',
                  description: '5 min read • Zod schemas across client and server.',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Subscribe to Signal Weekly',
                subtext: 'One thoughtful essay every Tuesday morning. No spam.',
                buttonLabel: 'Join Newsletter',
                recipientEmail: 'editor@signal.example',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Signal.',
                copyright: '© 2026 Signal Editorial.',
                links: [{ label: 'RSS', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'saffron-bistro',
    name: 'Saffron & Ember Bistro',
    category: 'Restaurant',
    description:
      'Warm dining showcase with seasonal menu highlights, dish gallery, chef quote, and table booking.',
    tags: ['Dining', 'Menu', 'Reservations'],
    featured: true,
    accentPrimary: '#F59E0B',
    accentSecondary: '#EF4444',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#F59E0B',
        accentColor: '#EF4444',
        backgroundColor: '#120C08',
        surfaceColor: '#1E140E',
        textColor: '#FEF3C7',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Saffron & Ember — Wood-Fired Seasonal Kitchen',
            description: 'Craft wood-fired dining, curated wines, and private table reservations.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Saffron & Ember',
                links: [
                  { label: 'Menu', href: '#features' },
                  { label: 'Reserve', href: '#contact' },
                ],
                ctaLabel: 'Book Table',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Open Tue – Sun • 5pm – 11pm',
                headline: 'Wood-fired seasonal plates crafted nightly.',
                subtext:
                  'Heirloom produce, open-hearth roasting, and natural cellar pairings in downtown.',
                primaryLabel: 'Reserve a Table',
                primaryHref: '#contact',
                secondaryLabel: 'Explore Menu',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('feat_1', 'features', {
              heading: 'Tasting Menu Highlights',
              subheading: 'Prepared daily from local farms.',
              items: [
                {
                  title: 'Charred Heirloom Carrots',
                  description: 'Whipped labneh, pistachio dukkah, wildflower honey ($16).',
                },
                {
                  title: 'Hearth-Roasted Sea Bass',
                  description: 'Saffron fennel broth, blistered cherry tomatoes ($34).',
                },
                {
                  title: 'Smoked Cardamom Tart',
                  description: 'Burnt vanilla cream and salted caramel ($14).',
                },
              ],
            }),
            b('gal_1', 'gallery', {
              heading: 'Inside the Kitchen',
              items: [
                {
                  caption: 'Wood-Fired Plates',
                  imageUrl:
                    'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Evening Dining Room',
                  imageUrl:
                    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Artisan Cocktails',
                  imageUrl:
                    'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=900&q=80',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Request a Reservation',
                subtext: 'Include preferred date, party size, and dietary notes.',
                buttonLabel: 'Request Table',
                recipientEmail: 'reservations@saffronember.example',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Saffron & Ember',
                copyright: '© 2026 Saffron & Ember Bistro • 214 Oak Street',
                links: [{ label: 'Menu', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'kinetic-agency',
    name: 'Kinetic Digital Agency',
    category: 'Agency',
    description:
      'Bold studio presence with service pillars, client showcase gallery, and discovery call form.',
    tags: ['Studio', 'Branding', 'B2B'],
    featured: false,
    accentPrimary: '#10B981',
    accentSecondary: '#3B82F6',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#10B981',
        accentColor: '#3B82F6',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Kinetic Studio — Brand & Product Design Agency',
            description:
              'Partnering with ambitious startups on brand identity, web platforms, and growth.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'KINETIC',
                links: [
                  { label: 'Services', href: '#features' },
                  { label: 'Clients', href: '#testimonials' },
                ],
                ctaLabel: 'Start Project',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Global Design & Engineering Studio',
                headline: 'We turn category challengers into market icons.',
                subtext:
                  'Strategy, visual identity, and flagship web experiences delivered in focused sprints.',
                primaryLabel: 'Book Discovery Call',
                primaryHref: '#contact',
                secondaryLabel: 'Our Capabilities',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'left' },
            ),
            b('feat_1', 'features', {
              heading: 'Core Capabilities',
              subheading: 'Multidisciplinary pods from concept to launch.',
              items: [
                {
                  title: 'Brand Systems',
                  description: 'Typography, motion language, and cohesive identity guidelines.',
                },
                {
                  title: 'Flagship Websites',
                  description: 'High-craft marketing sites tuned for conversion and speed.',
                },
                {
                  title: 'Product UI/UX',
                  description: 'Design systems and interactive prototypes for SaaS teams.',
                },
              ],
            }),
            b('test_1', 'testimonials', {
              heading: 'Client Perspectives',
              items: [
                {
                  quote:
                    'Kinetic doubled our enterprise demo conversion within 30 days of relaunch.',
                  author: 'Sora Takahashi',
                  role: 'VP Marketing, Relay',
                },
                {
                  quote: 'Rare blend of aesthetic precision and engineering velocity.',
                  author: 'Liam Vance',
                  role: 'Co-founder, Northstar',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Tell us about your launch',
                subtext: 'We take on three new studio partnerships each quarter.',
                buttonLabel: 'Send Brief',
                recipientEmail: 'studio@kinetic.example',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'KINETIC',
                copyright: '© 2026 Kinetic Studio LLC.',
                links: [{ label: 'Capabilities', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'lumen-ecommerce',
    name: 'Lumen Minimal Storefront',
    category: 'E-commerce',
    description:
      'Modern direct-to-consumer storefront featuring hero product launch, catalog grid, and bundle pricing.',
    tags: ['Store', 'D2C', 'Products'],
    featured: true,
    accentPrimary: '#0EA5E9',
    accentSecondary: '#6366F1',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#0EA5E9',
        accentColor: '#6366F1',
        mode: 'light',
        backgroundColor: '#F8FAFC',
        surfaceColor: '#FFFFFF',
        textColor: '#0F172A',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Lumen Goods — Minimalist Desk & Audio Hardware',
            description: 'Precision anodized aluminum desk accessories and studio audio.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'LUMEN',
                links: [
                  { label: 'Collection', href: '#gallery' },
                  { label: 'Bundles', href: '#pricing' },
                ],
                ctaLabel: 'Shop Now',
                ctaHref: '#pricing',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Limited Drop • Series 04',
                headline: 'Tactile hardware for focused workspaces.',
                subtext: 'Machined aluminum lamps, acoustic desk mats, and modular charging docks.',
                primaryLabel: 'Shop Series 04',
                primaryHref: '#pricing',
                secondaryLabel: 'View Lookbook',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('gal_1', 'gallery', {
              heading: 'Featured Collection',
              items: [
                {
                  caption: 'Lumen Task Lamp — $149',
                  imageUrl:
                    'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Studio Keycap Set — $79',
                  imageUrl:
                    'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Acoustic Desk Pad — $59',
                  imageUrl:
                    'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80',
                },
              ],
            }),
            b('price_1', 'pricing', {
              heading: 'Desk Setup Bundles',
              subheading: 'Free worldwide express shipping over $120.',
              tiers: [
                {
                  name: 'Essentials',
                  price: '$129',
                  description: 'Desk Pad + USB-C Dock',
                  ctaLabel: 'Order Essentials',
                  featured: false,
                },
                {
                  name: 'Creator Kit',
                  price: '$249',
                  description: 'Lamp + Pad + Keycaps',
                  ctaLabel: 'Order Creator Kit',
                  featured: true,
                },
                {
                  name: 'Studio Pro',
                  price: '$399',
                  description: 'Complete dual-desk suite',
                  ctaLabel: 'Order Studio Pro',
                  featured: false,
                },
              ],
            }),
            b(
              'foot_1',
              'footer',
              {
                brand: 'LUMEN',
                copyright: '© 2026 Lumen Hardware Co.',
                links: [{ label: 'Shipping', href: '#pricing' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'executive-resume',
    name: 'Executive Interactive Resume',
    category: 'Resume',
    description:
      'Crisp personal CV layout with executive summary, experience pillars, and direct recruiter contact.',
    tags: ['CV', 'Career', 'Minimal'],
    featured: false,
    accentPrimary: '#3B82F6',
    accentSecondary: '#14B8A6',
    builderState: {
      version: 1,
      theme: makeTheme({ primaryColor: '#3B82F6', accentColor: '#14B8A6' }),
      pages: [
        {
          id: 'page_home',
          name: 'Resume',
          path: '/',
          seo: {
            title: 'Priya Nair — Principal Product Manager (Resume)',
            description: '10+ years leading B2B SaaS, developer platforms, and PLG growth.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Priya Nair',
                links: [
                  { label: 'Experience', href: '#features' },
                  { label: 'Contact', href: '#contact' },
                ],
                ctaLabel: 'Download / Contact',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'San Francisco • Open to Leadership Roles',
                headline: 'Principal Product Manager scaling cloud platforms.',
                subtext:
                  'Led 0→1 developer tooling from seed to $28M ARR across cross-functional engineering orgs.',
                primaryLabel: 'Contact Me',
                primaryHref: '#contact',
                secondaryLabel: 'Experience Highlights',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'md', textAlign: 'left' },
            ),
            b('feat_1', 'features', {
              heading: 'Career Experience',
              subheading: 'Track record of high-ownership product delivery.',
              items: [
                {
                  title: 'Principal PM @ CloudScale (2023–Present)',
                  description: 'Owned core deployment workflow, lifting activation by 41%.',
                },
                {
                  title: 'Senior PM @ MetricFlow (2020–2023)',
                  description: 'Launched self-serve analytics tier reaching 14,000 teams.',
                },
                {
                  title: 'PM @ DevForge (2017–2020)',
                  description: 'Built CLI & API marketplace ecosystem with 80+ integrations.',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Reach Out Directly',
                subtext: 'Happy to share full references and product case studies.',
                buttonLabel: 'Send Note',
                recipientEmail: 'priya@example.com',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Priya Nair',
                copyright: '© 2026 Priya Nair.',
                links: [{ label: 'Experience', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'veloce-ai-startup',
    name: 'Veloce AI Startup',
    category: 'Startup',
    description:
      'High-impact startup launch page with waitlist CTA, architecture pillars, investor quotes, and pricing.',
    tags: ['AI', 'Waitlist', 'Launch'],
    featured: true,
    accentPrimary: '#A855F7',
    accentSecondary: '#3B82F6',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#A855F7',
        accentColor: '#3B82F6',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Home',
          path: '/',
          seo: {
            title: 'Veloce AI — Autonomous QA & Release Copilot',
            description: 'Catch regressions before production with deterministic AI test agents.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Veloce AI',
                links: [
                  { label: 'Platform', href: '#features' },
                  { label: 'Early Access', href: '#contact' },
                ],
                ctaLabel: 'Request Access',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Backed by Seed Partners • Beta Open',
                headline: 'Ship every release with autonomous QA.',
                subtext:
                  'Veloce spins up ephemeral browsers on every commit, verifies critical flows, and explains failures.',
                primaryLabel: 'Join Private Beta',
                primaryHref: '#contact',
                secondaryLabel: 'How It Works',
                secondaryHref: '#features',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('feat_1', 'features', {
              heading: 'Why engineering teams switch to Veloce',
              subheading: 'Deterministic verification in under 90 seconds.',
              items: [
                {
                  title: 'Self-Healing Selectors',
                  description: 'UI refactors no longer break brittle end-to-end suites.',
                },
                {
                  title: 'Video & Trace Replay',
                  description: 'Inspect DOM snapshots and network waterfalls on every failure.',
                },
                {
                  title: 'SOC2-Ready Isolation',
                  description: 'Ephemeral sandboxes wiped immediately after every test run.',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Request Early Access',
                subtext: 'Tell us your stack and we will onboard your repo this week.',
                buttonLabel: 'Request Beta Invite',
                recipientEmail: 'founders@veloce.example',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Veloce AI',
                copyright: '© 2026 Veloce Labs Inc.',
                links: [{ label: 'Platform', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'aperture-photography',
    name: 'Aperture Photography Studio',
    category: 'Photography',
    description:
      'Gallery-first visual showcase built for photographers, directors, and visual artists.',
    tags: ['Visual', 'Gallery', 'Darkroom'],
    featured: false,
    accentPrimary: '#EC4899',
    accentSecondary: '#8B5CF6',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#EC4899',
        accentColor: '#8B5CF6',
        backgroundColor: '#050508',
        surfaceColor: '#111118',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Gallery',
          path: '/',
          seo: {
            title: 'Aperture Studio — Editorial & Architectural Photography',
            description: 'Commissioned portraiture, architectural studies, and fine art prints.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'APERTURE',
                links: [
                  { label: 'Series', href: '#gallery' },
                  { label: 'Bookings', href: '#contact' },
                ],
                ctaLabel: 'Book Shoot',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Tokyo • London • New York',
                headline: 'Light, geometry, and quiet moments.',
                subtext: 'Editorial and architectural photography by Elena Varga.',
                primaryLabel: 'Explore Series',
                primaryHref: '#gallery',
                secondaryLabel: 'Commission Work',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'center' },
            ),
            b('gal_1', 'gallery', {
              heading: 'Monochrome & Dusk Series',
              items: [
                {
                  caption: 'Nordic Concrete Study',
                  imageUrl:
                    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Alpine Fog 04',
                  imageUrl:
                    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80',
                },
                {
                  caption: 'Neon Rain Midnight',
                  imageUrl:
                    'https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=900&q=80',
                },
              ],
            }),
            b(
              'contact_1',
              'contact',
              {
                heading: 'Bookings & Print Inquiries',
                subtext: 'Available for editorial assignments and gallery prints worldwide.',
                buttonLabel: 'Send Inquiry',
                recipientEmail: 'studio@aperture.example',
              },
              { textAlign: 'center' },
            ),
            b(
              'foot_1',
              'footer',
              {
                brand: 'APERTURE',
                copyright: '© 2026 Aperture Studio.',
                links: [{ label: 'Bookings', href: '#contact' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'orbit-docs-hub',
    name: 'Orbit Developer Docs',
    category: 'Docs',
    description:
      'Clean technical documentation portal with quickstart guide, SDK reference cards, and support CTA.',
    tags: ['Documentation', 'SDK', 'API'],
    featured: false,
    accentPrimary: '#38BDF8',
    accentSecondary: '#818CF8',
    builderState: {
      version: 1,
      theme: makeTheme({ primaryColor: '#38BDF8', accentColor: '#818CF8', fontFamily: 'mono' }),
      pages: [
        {
          id: 'page_home',
          name: 'Docs Home',
          path: '/',
          seo: {
            title: 'Orbit Docs — SDKs, REST API & Quickstart',
            description: 'Official developer documentation for Orbit Cloud APIs and webhooks.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Orbit Docs',
                links: [
                  { label: 'Quickstart', href: '#features' },
                  { label: 'API Guides', href: '#section' },
                ],
                ctaLabel: 'API Keys',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'SDK v2.4 Documentation',
                headline: 'Integrate Orbit in five lines of TypeScript.',
                subtext:
                  'Typed SDKs, signed webhook verification, and interactive deployment guides.',
                primaryLabel: 'Quickstart Guide',
                primaryHref: '#features',
                secondaryLabel: 'Support',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'md', textAlign: 'left' },
            ),
            b('feat_1', 'features', {
              heading: 'Core Guides',
              subheading: 'Everything needed to ship production integrations.',
              items: [
                {
                  title: '01. Authentication',
                  description: 'Exchange bearer tokens and configure scoped API keys.',
                },
                {
                  title: '02. Webhooks',
                  description: 'Verify HMAC-SHA256 signatures on deployment events.',
                },
                {
                  title: '03. Rate Limits',
                  description: 'Token bucket headers and automatic exponential backoff.',
                },
              ],
            }),
            b('sec_1', 'section', {
              eyebrow: 'SDK Snippet',
              heading: 'npm install @orbit/sdk',
              body: 'Initialize OrbitClient with your project key and deploy static bundles programmatically from CI.',
            }),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Orbit Docs',
                copyright: '© 2026 Orbit Developer Platform.',
                links: [{ label: 'Quickstart', href: '#features' }],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'pulse-creator-links',
    name: 'Pulse Creator Link Hub',
    category: 'Landing Page',
    description:
      'Mobile-first link-in-bio hub with intro hero, featured drops, and direct sponsor contact.',
    tags: ['Creators', 'Bio', 'Mobile'],
    featured: false,
    accentPrimary: '#A855F7',
    accentSecondary: '#EC4899',
    builderState: {
      version: 1,
      theme: makeTheme({ primaryColor: '#A855F7', accentColor: '#EC4899' }),
      pages: [
        {
          id: 'page_home',
          name: 'Links',
          path: '/',
          seo: {
            title: 'Pulse — Creator Links & Gear',
            description: 'All links, presets, and collaborations.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'hero_1',
              'hero',
              {
                eyebrow: '@pulse.creates',
                headline: 'Filmmaker, designer & indie builder.',
                subtext: 'Weekly YouTube breakdowns, LUT packs, and open-source UI kits.',
                primaryLabel: 'Watch Latest Video',
                primaryHref: '#features',
                secondaryLabel: 'Sponsorships',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'md', textAlign: 'center' },
            ),
            b('feat_1', 'features', {
              heading: 'Featured Links',
              subheading: 'Curated resources and current projects.',
              items: [
                {
                  title: 'Creator LUT Pack v3',
                  description: '12 cinematic color grades for Sony & Fuji.',
                },
                {
                  title: 'Notion Studio OS',
                  description: 'My exact video production & sponsor tracker.',
                },
                {
                  title: 'Weekly Newsletter',
                  description: 'Behind-the-scenes gear and workflow notes.',
                },
              ],
            }),
            b(
              'foot_1',
              'footer',
              {
                brand: '@pulse.creates',
                copyright: '© 2026 Pulse Media.',
                links: [],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
  {
    id: 'kinetix-designer-portfolio',
    name: 'Kinetix Product Designer',
    category: 'Portfolio',
    description:
      'Light-mode editorial portfolio highlighting product design systems and visual prototypes.',
    tags: ['Light Mode', 'UI/UX', 'Design'],
    featured: false,
    accentPrimary: '#4F46E5',
    accentSecondary: '#0EA5E9',
    builderState: {
      version: 1,
      theme: makeTheme({
        primaryColor: '#4F46E5',
        accentColor: '#0EA5E9',
        mode: 'light',
        backgroundColor: '#F8FAFC',
        surfaceColor: '#FFFFFF',
        textColor: '#0F172A',
        fontFamily: 'plus-jakarta',
      }),
      pages: [
        {
          id: 'page_home',
          name: 'Portfolio',
          path: '/',
          seo: {
            title: 'Kinetix — Product Designer Portfolio',
            description: 'Interfaces, motion, and design systems.',
            ogImageUrl: '',
          },
          blocks: [
            b(
              'nav_1',
              'navbar',
              {
                brand: 'Kinetix',
                links: [
                  { label: 'Case Studies', href: '#features' },
                  { label: 'Contact', href: '#contact' },
                ],
                ctaLabel: 'Say Hello',
                ctaHref: '#contact',
              },
              { paddingY: 'sm' },
            ),
            b(
              'hero_1',
              'hero',
              {
                eyebrow: 'Product Design & Motion',
                headline: 'Crafting software people love opening every morning.',
                subtext:
                  'Design lead focused on developer tools, creative canvases, and accessible systems.',
                primaryLabel: 'View Case Studies',
                primaryHref: '#features',
                secondaryLabel: 'Contact',
                secondaryHref: '#contact',
                imageUrl: '',
              },
              { paddingY: 'lg', textAlign: 'left' },
            ),
            b('feat_1', 'features', {
              heading: 'Selected Case Studies',
              subheading: 'End-to-end product design from research to shipped tokens.',
              items: [
                {
                  title: 'Canvas Studio 2.0',
                  description: 'Redesigned multiplayer inspector cutting onboarding time by 50%.',
                },
                {
                  title: 'Fintech Mobile Wallet',
                  description: 'Streamlined instant transfers with tactile micro-animations.',
                },
                {
                  title: 'Prism Design Tokens',
                  description: 'Unified multi-brand Figma-to-Tailwind token pipeline.',
                },
              ],
            }),
            b(
              'foot_1',
              'footer',
              {
                brand: 'Kinetix',
                copyright: '© 2026 Kinetix Design.',
                links: [],
              },
              { paddingY: 'sm' },
            ),
          ],
        },
      ],
    },
  },
];

export function getCompiledTemplateFiles(template: BuiltInTemplate): Array<{
  relativePath: string;
  content: string;
}> {
  const compiled = compileBuilderToFiles(template.builderState);
  return [
    ...compiled,
    {
      relativePath: 'preview.svg',
      content: buildTemplatePreviewSvg(template),
    },
  ];
}
