import { DEFAULT_TECHNICAL_SKILLS } from '@/lib/builder/skills';
import type {
  BuilderBlock,
  BuilderBlockStyle,
  BuilderBlockType,
  BuilderDocument,
} from '@/lib/builder/types';

function makeBlockId(): string {
  return `blk_${Math.random().toString(36).slice(2, 10)}`;
}

const DEFAULT_STYLE: BuilderBlockStyle = {
  backgroundColor: '',
  textColor: '',
  accentColor: '',
  paddingY: 'md',
  textAlign: 'left',
  animation: 'fade-up',
};

export interface LibraryComponentMeta {
  type: BuilderBlockType;
  label: string;
  category: 'Layout' | 'Sections' | 'Elements';
  description: string;
}

export const BUILDER_LIBRARY_ITEMS: LibraryComponentMeta[] = [
  {
    type: 'navbar',
    label: 'Navbar',
    category: 'Layout',
    description: 'Top brand & navigation links',
  },
  {
    type: 'hero',
    label: 'Hero',
    category: 'Sections',
    description: 'Headline, subtext, CTAs & visual',
  },
  {
    type: 'features',
    label: 'Technical Skills',
    category: 'Sections',
    description: 'Responsive skill cards with optional icons',
  },
  {
    type: 'pricing',
    label: 'Pricing',
    category: 'Sections',
    description: 'Free / Pro / Team tiers',
  },
  { type: 'gallery', label: 'Gallery', category: 'Sections', description: 'Responsive image grid' },
  {
    type: 'testimonials',
    label: 'Testimonials',
    category: 'Sections',
    description: 'Customer quotes & avatars',
  },
  {
    type: 'contact',
    label: 'Contact Form',
    category: 'Sections',
    description: 'Interactive contact card',
  },
  { type: 'footer', label: 'Footer', category: 'Layout', description: 'Bottom links & copyright' },
  {
    type: 'section',
    label: 'Section',
    category: 'Layout',
    description: 'Generic content container',
  },
  { type: 'text', label: 'Text', category: 'Elements', description: 'Heading & rich paragraph' },
  { type: 'image', label: 'Image', category: 'Elements', description: 'Responsive media frame' },
  { type: 'button', label: 'Button', category: 'Elements', description: 'Standalone gradient CTA' },
  {
    type: 'app_portal',
    label: 'Full-Stack App Portal',
    category: 'Sections',
    description: 'Search, CRUD workflows & Admin desk',
  },
];

export function createDefaultBlock(type: BuilderBlockType): BuilderBlock {
  const id = makeBlockId();
  switch (type) {
    case 'navbar':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'sm' },
        props: {
          brand: 'Aurora Studio',
          links: [
            { label: 'Features', href: '#features' },
            { label: 'Pricing', href: '#pricing' },
            { label: 'Contact', href: '#contact' },
          ],
          ctaLabel: 'Get Started',
          ctaHref: '#contact',
        },
      };
    case 'hero':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'lg', textAlign: 'center' },
        props: {
          eyebrow: 'Launched on CloudNest',
          headline: 'Build something unforgettable on the web.',
          subtext:
            'Design fast, responsive pages visually and publish clean HTML & CSS straight to your personal cloud.',
          primaryLabel: 'Start Free',
          primaryHref: '#pricing',
          secondaryLabel: 'Learn More',
          secondaryHref: '#features',
          imageUrl: '',
        },
      };
    case 'features':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE },
        props: {
          heading: 'Technical Skills',
          subheading: 'Core languages, tools, and cloud technologies I build with.',
          items: DEFAULT_TECHNICAL_SKILLS.map((item) => ({ ...item })),
        },
      };
    case 'pricing':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE },
        props: {
          heading: 'Simple, transparent pricing',
          subheading: 'Start free and upgrade only as you grow.',
          tiers: [
            {
              name: 'Starter',
              price: '$0',
              description: 'For personal sites & prototypes',
              ctaLabel: 'Choose Starter',
              featured: false,
            },
            {
              name: 'Pro',
              price: '$19',
              description: 'For growing products & studios',
              ctaLabel: 'Go Pro',
              featured: true,
            },
            {
              name: 'Scale',
              price: '$49',
              description: 'For teams & custom integrations',
              ctaLabel: 'Contact Sales',
              featured: false,
            },
          ],
        },
      };
    case 'gallery':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE },
        props: {
          heading: 'Selected Work',
          items: [
            {
              caption: 'Cloud Dashboard Concept',
              imageUrl:
                'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=900&q=80',
            },
            {
              caption: 'Minimal Architecture',
              imageUrl:
                'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80',
            },
            {
              caption: 'Creative Workspace',
              imageUrl:
                'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=80',
            },
          ],
        },
      };
    case 'testimonials':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE },
        props: {
          heading: 'Trusted by creators',
          items: [
            {
              quote: 'Cleanest workflow I have ever used—our launch page went live in minutes.',
              author: 'Maya Lin',
              role: 'Founder, StudioK',
            },
            {
              quote: 'Exporting semantic HTML/CSS straight to cloud storage is a superpower.',
              author: 'Devon Patel',
              role: 'Product Engineer',
            },
          ],
        },
      };
    case 'contact':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, textAlign: 'center' },
        props: {
          heading: 'Get in touch',
          subtext: 'Have a project in mind? Send us a message and we will respond within 24 hours.',
          buttonLabel: 'Send Message',
          recipientEmail: 'hello@example.com',
        },
      };
    case 'footer':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'sm' },
        props: {
          brand: 'Aurora Studio',
          copyright: `© ${new Date().getFullYear()} Aurora Studio. Built with CloudNest.`,
          links: [
            { label: 'Privacy', href: '#privacy' },
            { label: 'Terms', href: '#terms' },
          ],
        },
      };
    case 'text':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'sm' },
        props: {
          heading: 'Editorial Heading',
          body: 'Double-click any heading or paragraph on the canvas to edit copy inline.',
        },
      };
    case 'image':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'sm', textAlign: 'center' },
        props: {
          imageUrl:
            'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
          alt: 'Abstract gradient artwork',
          caption: 'Add any image URL or asset path from your Files tab.',
        },
      };
    case 'button':
      return {
        id,
        type,
        style: { ...DEFAULT_STYLE, paddingY: 'sm', textAlign: 'center' },
        props: {
          label: 'Explore More',
          href: '#features',
          variant: 'primary',
        },
      };
    case 'app_portal':
      return {
        id,
        type: 'app_portal',
        style: { ...DEFAULT_STYLE },
        props: {
          title: 'Connected Application Workspace',
          catalogEntity: 'items',
          catalogLabel: 'Catalog Items',
          submissionEntity: 'requests',
          submissionLabel: 'Submitted Requests',
          actionButtonLabel: 'Select',
          submissionFormHeading: 'Submit Request',
          workflowStatuses: ['Pending', 'Confirmed', 'Completed'],
          supportsCoupons: false,
          seedCatalog: [],
          initialMode: 'user',
        },
      };
    case 'section':
    default:
      return {
        id,
        type: 'section',
        style: { ...DEFAULT_STYLE },
        props: {
          eyebrow: 'Section',
          heading: 'Custom Content Section',
          body: 'Use this flexible section to highlight a story, announcement, or product update.',
        },
      };
  }
}

export function createInitialBuilderDocument(projectName = 'My CloudNest Site'): BuilderDocument {
  return {
    version: 1,
    theme: {
      primaryColor: '#E5142B',
      accentColor: '#C20F23',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#101014',
      textColor: '#FFFFFF',
      fontFamily: 'inter',
      borderRadius: 'xl',
      mode: 'dark',
    },
    pages: [
      {
        id: 'page_home',
        name: 'Home',
        path: '/',
        seo: {
          title: projectName,
          description: `${projectName} — built and deployed on CloudNest.`,
          ogImageUrl: '',
        },
        blocks: [
          {
            ...createDefaultBlock('navbar'),
            props: {
              brand: projectName,
              links: [
                { label: 'Features', href: '#features' },
                { label: 'Pricing', href: '#pricing' },
                { label: 'Contact', href: '#contact' },
              ],
              ctaLabel: 'Get Started',
              ctaHref: '#contact',
            },
          },
          createDefaultBlock('hero'),
          createDefaultBlock('features'),
          createDefaultBlock('footer'),
        ],
      },
    ],
  };
}
