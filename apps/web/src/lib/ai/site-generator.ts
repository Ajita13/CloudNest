import { z } from 'zod';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import type { BuilderBlock, BuilderDocument, BuilderTheme } from '@/lib/builder/types';
import {
  runGeneratedApplicationVerification,
  type GeneratedAppVerificationReport,
} from './app-verifier';
import {
  applyGenerationOverridesAndPages,
  buildExtendedCategorySpec,
  buildWebsiteBlueprintFromSpec,
  EXTENDED_CURATED_IMAGES,
} from './site-categories';
import {
  buildApplicationArchitectureFromTitle,
  type ApplicationArchitecture,
} from './title-intelligence';
import {
  WEBSITE_CATEGORIES,
  websiteCategorySchema,
  type AiSiteGenerationOptions,
  type WebsiteBlueprint,
  type WebsiteCategory,
} from './website-blueprint';

export type SiteDomainKind = WebsiteCategory;

export const generatedItemSchema = z.object({
  title: z.string().trim().min(1).max(90),
  category: z.string().trim().min(1).max(40),
  price: z.string().trim().max(32).optional(),
  badge: z.string().trim().max(32).optional(),
  description: z.string().trim().min(1).max(260),
});

export const generatedCardSchema = z.object({
  title: z.string().trim().min(1).max(90),
  subtitle: z.string().trim().max(90).optional(),
  badge: z.string().trim().max(32).optional(),
  meta: z.string().trim().max(32).optional(),
  description: z.string().trim().min(1).max(260),
});

export const generatedDetailSchema = z.object({
  label: z.string().trim().min(1).max(50),
  value: z.string().trim().min(1).max(160),
});

export const generatedTestimonialSchema = z.object({
  quote: z.string().trim().min(5).max(280),
  author: z.string().trim().min(1).max(60),
  role: z.string().trim().min(1).max(80),
});

export const generatedSiteSpecSchema = z.object({
  domain: websiteCategorySchema,
  formMode: z.enum(['reservation', 'contact']),
  theme: z.object({
    primaryColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#F59E0B'),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#EF4444'),
    backgroundColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#0D0D10'),
    surfaceColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#16161C'),
    textColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default('#F8FAFC'),
    fontFamily: z.enum(['inter', 'plus-jakarta', 'mono']).default('plus-jakarta'),
    mode: z.enum(['dark', 'light']).default('dark'),
  }),
  seoTitle: z.string().trim().min(2).max(100),
  seoDescription: z.string().trim().min(5).max(220),
  brandName: z.string().trim().min(2).max(60),
  brandTagline: z.string().trim().min(5).max(180),
  hero: z.object({
    eyebrow: z.string().trim().min(2).max(80),
    headline: z.string().trim().min(4).max(140),
    subtext: z.string().trim().min(10).max(280),
    primaryCtaLabel: z.string().trim().min(2).max(36),
    secondaryCtaLabel: z.string().trim().min(2).max(36),
  }),
  story: z.object({
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(100),
    body: z.string().trim().min(20).max(700),
    highlights: z.array(generatedDetailSchema).min(2).max(4),
  }),
  leader: z.object({
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(100),
    body: z.string().trim().min(20).max(700),
    highlights: z.array(generatedCardSchema).min(2).max(3),
  }),
  catalog: z.object({
    navLabel: z.string().trim().min(2).max(24),
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(100),
    subheading: z.string().trim().max(220),
    items: z.array(generatedItemSchema).min(6).max(16),
  }),
  specials: z.object({
    navLabel: z.string().trim().min(2).max(24),
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(100),
    body: z.string().trim().max(260),
    cards: z.array(generatedCardSchema).min(3).max(4),
  }),
  experience: z.object({
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(100),
    body: z.string().trim().max(260),
    cards: z.array(generatedCardSchema).min(3).max(4),
  }),
  galleryHeading: z.string().trim().min(2).max(80),
  galleryCaptions: z.array(z.string().trim().min(2).max(80)).min(4).max(6),
  testimonialsHeading: z.string().trim().min(2).max(80),
  testimonials: z.array(generatedTestimonialSchema).min(2).max(3),
  hours: z.object({
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(80),
    body: z.string().trim().max(220),
    rows: z.array(generatedDetailSchema).min(3).max(6),
  }),
  location: z.object({
    eyebrow: z.string().trim().max(60),
    heading: z.string().trim().min(2).max(80),
    body: z.string().trim().max(240),
    rows: z.array(generatedDetailSchema).min(3).max(5),
  }),
  form: z.object({
    navLabel: z.string().trim().min(2).max(24),
    heading: z.string().trim().min(2).max(90),
    subtext: z.string().trim().max(220),
    buttonLabel: z.string().trim().min(2).max(36),
  }),
});

export type GeneratedSiteSpec = z.infer<typeof generatedSiteSpecSchema>;

const CURATED_IMAGES_BY_DOMAIN: Record<
  SiteDomainKind,
  { hero: string; story: string; leader: string; gallery: string[] }
> = {
  restaurant: {
    hero: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80',
    ],
  },
  portfolio: {
    hero: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=900&q=80',
    ],
  },
  saas: {
    hero: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80',
    ],
  },
  general: {
    hero: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1507208773393-40d9fc670acf?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=900&q=80',
    ],
  },
  ...EXTENDED_CURATED_IMAGES,
};

export function inferSiteDomain(
  projectName: string,
  prompt: string,
  explicitCategory?: 'auto' | WebsiteCategory,
): SiteDomainKind {
  if (explicitCategory && explicitCategory !== 'auto') {
    return explicitCategory;
  }
  const text = `${projectName} ${prompt}`.toLowerCase();
  if (
    /\b(restaurant|bistro|cafe|coffee|bakery|kitchen|dining|trattoria|pizzeria|steakhouse|sushi|menu|chef|culinary|eatery|bar|grill)\b/.test(
      text,
    )
  ) {
    return 'restaurant';
  }
  if (/\b(portfolio|developer|engineer|designer|freelance|resume|cv|architect)\b/.test(text)) {
    return 'portfolio';
  }
  if (
    /\b(shop|store|storefront|ecommerce|e-commerce|merch|cart|checkout|boutique|retail|apparel)\b/.test(
      text,
    )
  ) {
    return 'ecommerce';
  }
  if (
    /\b(school|academy|university|college|course|courses|education|campus|faculty|bootcamp|learning)\b/.test(
      text,
    )
  ) {
    return 'education';
  }
  if (
    /\b(hospital|healthcare|medical|clinic|doctor|doctors|patient|cardiology|pediatrics|dental|pharmacy|wellness|spa|yoga|fitness|gym|salon|massage|therapy|pilates)\b/.test(
      text,
    )
  ) {
    return 'healthcare';
  }
  if (
    /\b(travel|tour|tours|trip|itinerary|expedition|hotel|resort|vacation|flight|destination)\b/.test(
      text,
    )
  ) {
    return 'travel';
  }
  if (
    /\b(event|conference|summit|meetup|festival|expo|symposium|keynote|tickets|wedding)\b/.test(
      text,
    )
  ) {
    return 'event';
  }
  if (/\b(photography|photographer|photo\s+studio|portrait|gallery|shoots|camera)\b/.test(text)) {
    return 'photography';
  }
  if (
    /\b(saas|software|platform|app|analytics|cloud|ai\s+tool|automation|api|startup)\b/.test(text)
  ) {
    return 'saas';
  }
  if (
    /\b(business|corporate|enterprise|advisory|firm|logistics|legal|finance|agency|studio|consult|consulting|creative|marketing|branding)\b/.test(
      text,
    )
  ) {
    return 'business';
  }
  if (/\b(personal|blog|journal|garden|author|writer|creator)\b/.test(text)) {
    return 'personal';
  }
  return 'general';
}

function makeSampleEmailHandle(brandName: string): string {
  const slug =
    brandName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 20) || 'site';
  return `hello@${slug}.example`;
}

export function buildDeterministicSiteSpec(params: {
  projectName: string;
  prompt?: string;
  category?: 'auto' | WebsiteCategory;
}): GeneratedSiteSpec {
  const cleanName = params.projectName.trim() || 'CloudNest Site';
  const promptText = (params.prompt ?? '').trim();
  const domain = inferSiteDomain(cleanName, promptText, params.category);
  const sampleEmail = makeSampleEmailHandle(cleanName);

  if (
    domain === 'ecommerce' ||
    domain === 'education' ||
    domain === 'healthcare' ||
    domain === 'travel' ||
    domain === 'business' ||
    domain === 'event' ||
    domain === 'photography' ||
    domain === 'personal'
  ) {
    return buildExtendedCategorySpec(domain, cleanName, promptText, sampleEmail);
  }

  if (domain === 'restaurant') {
    return {
      domain: 'restaurant',
      formMode: 'reservation',
      theme: {
        primaryColor: '#F59E0B',
        accentColor: '#EF4444',
        backgroundColor: '#120C08',
        surfaceColor: '#1E140E',
        textColor: '#FEF3C7',
        fontFamily: 'plus-jakarta',
        mode: 'dark',
      },
      seoTitle: `${cleanName} — Wood-Fired Seasonal Kitchen`,
      seoDescription:
        promptText.slice(0, 180) ||
        `${cleanName}: seasonal kitchen, curated dining experience, chef specials, and online table requests.`,
      brandName: cleanName,
      brandTagline:
        'Neighborhood seasonal dining featuring open-hearth cooking, curated cellar pairings, and welcoming hospitality.',
      hero: {
        eyebrow: 'Seasonal Kitchen • Dining & Reservations (Sample Hours Below)',
        headline: 'Wood-fired seasonal cuisine crafted nightly from regional harvests.',
        subtext:
          promptText ||
          `Experience open-hearth roasting, small-batch sauces, and thoughtful hospitality at ${cleanName}. Explore our full menu or send a reservation request below.`,
        primaryCtaLabel: 'Reserve a Table',
        secondaryCtaLabel: 'Explore Full Menu',
      },
      story: {
        eyebrow: 'Our Story',
        heading: `Rooted in flame, craftsmanship, and shared tables at ${cleanName}`,
        body: `${cleanName} brings together live-fire cooking, peak-season produce from local growers, and an unhurried neighborhood dining room. Every evening begins with slow-simmered broths, hand-rolled doughs, and wood-coal roasting designed for both celebratory dinners and relaxed midweek plates.\n\n(Sample brand story — customize with your founding history and sourcing notes in the Visual Builder.)`,
        highlights: [
          { label: 'Kitchen Style', value: 'Oak & fruitwood open-hearth roasting' },
          { label: 'Sourcing', value: 'Seasonal farm produce & coastal seafood (Sample)' },
          { label: 'Dietary Care', value: 'Vegetarian, vegan & gluten-conscious dishes marked' },
        ],
      },
      leader: {
        eyebrow: 'Meet the Chef',
        heading: 'Executive Chef Profile (Sample Bio — Update with Your Team)',
        body: 'Led by our sample Executive Chef Elena Rostova (replace with your chef’s name and culinary background), the kitchen balances bright Mediterranean citrus, warm spice infusions like roasted saffron, and crisp char from our custom brick hearth.\n\nEvery menu section is built for clean seasonal rotation rather than static dishes.',
        highlights: [
          {
            title: 'Live-Fire Technique',
            subtitle: 'Signature Approach',
            badge: 'Craft',
            meta: 'Daily Prep',
            description: 'Whole herbs, ember-kissed vegetables, and house-cured marinades.',
          },
          {
            title: 'Zero-Waste Pantry',
            subtitle: 'Sustainable Kitchen',
            badge: 'Pantry',
            meta: 'House Made',
            description: 'Pickled stems, infused oils, and roasted bone & vegetable stocks.',
          },
          {
            title: 'Pairing Program',
            subtitle: 'Cellar & Zero-Proof',
            badge: 'Beverage',
            meta: 'Curated',
            description: 'Small-producer wines alongside botanical house-brewed sodas.',
          },
        ],
      },
      catalog: {
        navLabel: 'Menu',
        eyebrow: 'Complete Menu',
        heading: 'Categorized Seasonal Menu (Sample Items & Pricing)',
        subheading:
          'Filter by course below to explore starters, wood-fired mains, artisan desserts, and craft drinks.',
        items: [
          {
            title: 'Charred Heirloom Carrots',
            category: 'Starters',
            price: '$16',
            badge: 'Vegetarian',
            description: 'Whipped labneh, pistachio dukkah, wildflower honey, mint oil.',
          },
          {
            title: 'Smoked Whipped Ricotta & Sourdough',
            category: 'Starters',
            price: '$15',
            badge: 'Shareable',
            description: 'Hearth-grilled country bread, flaky sea salt, thyme oil.',
          },
          {
            title: 'Crispy Maitake & Saffron Aioli',
            category: 'Starters',
            price: '$17',
            badge: 'Vegan',
            description: 'Tempura maitake mushrooms, preserved lemon zest, rosemary.',
          },
          {
            title: 'Hearth-Roasted Sea Bass',
            category: 'Mains',
            price: '$34',
            badge: 'Signature',
            description: 'Saffron fennel broth, blistered cherry tomatoes, grilled lemon.',
          },
          {
            title: 'Ember-Seared Ribeye (Sample)',
            category: 'Mains',
            price: '$46',
            badge: 'Wood-Fired',
            description: 'Shallot jus, roasted fingerling potatoes, charred broccolini.',
          },
          {
            title: 'Hand-Cut Saffron Tagliatelle',
            category: 'Mains',
            price: '$29',
            badge: 'House Pasta',
            description: 'Confit cherry tomatoes, toasted breadcrumbs, aged pecorino.',
          },
          {
            title: 'Spiced Cauliflower Steak',
            category: 'Mains',
            price: '$26',
            badge: 'Gluten-Free',
            description: 'Roasted garlic tahini, pomegranate seeds, crispy chickpeas.',
          },
          {
            title: 'Smoked Cardamom Tart',
            category: 'Desserts',
            price: '$14',
            badge: 'Pastry',
            description: 'Burnt vanilla bean cream, salted caramel drizzle, almond crumble.',
          },
          {
            title: 'Warm Dark Chocolate Torte',
            category: 'Desserts',
            price: '$15',
            badge: 'Gluten-Free',
            description: 'Espresso sea salt, macerated berries, whipped creme fraiche.',
          },
          {
            title: 'Saffron Honey Gelato',
            category: 'Desserts',
            price: '$12',
            badge: 'Chilled',
            description: 'Toasted pistachios and crisp cinnamon pizzelle.',
          },
          {
            title: 'Ember Citrus Spritz',
            category: 'Drinks',
            price: '$14',
            badge: 'House Cocktail',
            description: 'Blood orange, rosemary cordial, sparkling dry aperitif.',
          },
          {
            title: 'Smoked Fig & Ginger Fizz',
            category: 'Drinks',
            price: '$9',
            badge: 'Zero-Proof',
            description: 'House ginger beer, fig reduction, fresh lime peel.',
          },
        ],
      },
      specials: {
        navLabel: 'Specials',
        eyebrow: 'Chef Specials',
        heading: 'Limited-Run Seasonal Specials (Sample Features)',
        body: 'Rotating evening creations prepared in small batches while ingredients are at peak harvest.',
        cards: [
          {
            title: 'Saffron Shellfish Tasting',
            subtitle: 'Weekend Feature',
            badge: 'Chef Special',
            meta: '$42 (Sample)',
            description: 'Pan-roasted scallops, mussels, fennel pollen broth, grilled levain.',
          },
          {
            title: 'Sunday Family Roast',
            subtitle: 'Sundays from 5 PM',
            badge: 'For Two',
            meta: '$78 (Sample)',
            description: 'Herb-crusted roast platter with ember vegetables and shared dessert.',
          },
          {
            title: 'Midweek Sommelier Flight',
            subtitle: 'Tue – Thu Pairings',
            badge: 'Cellar Pick',
            meta: '$28 (Sample)',
            description: 'Three curated half-glass pairings matched to tasting courses.',
          },
        ],
      },
      experience: {
        eyebrow: 'Dining Experience',
        heading: 'Designed for Intimate Dinners, Chef Counters & Gatherings',
        body: 'Choose your preferred seating atmosphere when sending a reservation request.',
        cards: [
          {
            title: 'Open Hearth Counter',
            badge: 'Front Row',
            meta: '2–4 Guests',
            description: 'Watch dishes finish over glowing embers with direct kitchen energy.',
          },
          {
            title: 'Main Dining Room',
            badge: 'Warm Lighting',
            meta: '2–8 Guests',
            description: 'Acoustic comfort, linen-free warmth, and relaxed table pacing.',
          },
          {
            title: 'Private Alcove Table',
            badge: 'Celebrations',
            meta: 'Up to 14 Guests',
            description: 'Dedicated group seating for milestone dinners (request in advance).',
          },
        ],
      },
      galleryHeading: 'Inside the Kitchen & Dining Room',
      galleryCaptions: [
        'Wood-Fired Plates',
        'Evening Dining Room',
        'Artisan Cocktails',
        'Open-Hearth Preparation',
        'Plated Seasonal Entrees',
        'Fresh Harvest Ingredients',
      ],
      testimonialsHeading: 'Guest Impressions (Sample Placeholders)',
      testimonials: [
        {
          quote:
            'Sample review: Warm lighting, attentive pacing, and memorable hearth-roasted flavors.',
          author: 'Sample Guest A',
          role: 'Placeholder Review — Replace with verified feedback',
        },
        {
          quote:
            'Sample review: Balanced tasting menu with thoughtful vegetarian dishes and cocktails.',
          author: 'Sample Guest B',
          role: 'Placeholder Review — Replace with verified feedback',
        },
        {
          quote: 'Sample review: Easy table request workflow and cozy evening atmosphere.',
          author: 'Sample Guest C',
          role: 'Placeholder Review — Replace with verified feedback',
        },
      ],
      hours: {
        eyebrow: 'Hours',
        heading: 'Opening Hours (Sample Schedule — Update Before Launch)',
        body: 'Kitchen closes 30 minutes prior to closing time. Private dining inquiries welcome via the reservation form.',
        rows: [
          { label: 'Tuesday – Thursday', value: '5:00 PM – 10:00 PM (Sample)' },
          { label: 'Friday – Saturday', value: '5:00 PM – 11:00 PM (Sample)' },
          { label: 'Sunday Dinner', value: '4:30 PM – 9:30 PM (Sample)' },
          { label: 'Monday', value: 'Closed for Pantry & Hearth Prep (Sample)' },
        ],
      },
      location: {
        eyebrow: 'Location & Contact',
        heading: 'Visit or Contact Us (Sample Placeholders — Update Real Details)',
        body: 'Replace the sample placeholder location details below with your verified venue address, phone line, and directions.',
        rows: [
          {
            label: 'Address (Sample)',
            value: '100 Culinary Promenade, Sample District (Replace with real address)',
          },
          {
            label: 'Phone (Sample)',
            value: '+1 (555) 010-2400 (Sample placeholder — do not dial)',
          },
          {
            label: 'Email (Sample)',
            value: sampleEmail,
          },
          {
            label: 'Parking & Access (Sample)',
            value: 'Street parking & step-free dining room entrance (Sample note)',
          },
        ],
      },
      form: {
        navLabel: 'Reserve',
        heading: 'Request a Reservation',
        subtext:
          'Submit your preferred date, party size, and dietary notes. Requests are logged cleanly for venue review.',
        buttonLabel: 'Request Table',
      },
    };
  }

  if (domain === 'portfolio') {
    return {
      domain: 'portfolio',
      formMode: 'contact',
      theme: {
        primaryColor: '#3B82F6',
        accentColor: '#8B5CF6',
        backgroundColor: '#070914',
        surfaceColor: '#101528',
        textColor: '#F8FAFC',
        fontFamily: 'inter',
        mode: 'dark',
      },
      seoTitle: `${cleanName} — Portfolio & Case Studies`,
      seoDescription:
        promptText.slice(0, 180) ||
        `${cleanName}: engineering case studies, technical architecture, visual gallery, and direct project inquiries.`,
      brandName: cleanName,
      brandTagline:
        'Independent engineering & product craft focused on resilient architecture, clarity, and shipped outcomes.',
      hero: {
        eyebrow: 'Portfolio • Systems, UI Engineering & Advisory',
        headline: `Designing & shipping reliable software at ${cleanName}.`,
        subtext:
          promptText ||
          'Full-stack architecture, interactive interfaces, and measurable technical execution from concept through production rollout.',
        primaryCtaLabel: 'Start a Conversation',
        secondaryCtaLabel: 'Explore Work',
      },
      story: {
        eyebrow: 'About',
        heading: `Engineering philosophy & background behind ${cleanName}`,
        body: `${cleanName} focuses on maintainable software, accessible user interfaces, and pragmatic systems design. Every engagement begins with clear scope, measurable latency and reliability goals, and clean handoff documentation.\n\n(Sample bio copy — tailor with your real career timeline and milestones.)`,
        highlights: [
          { label: 'Specialty', value: 'Full-stack TypeScript, APIs & Design Systems' },
          { label: 'Collaboration', value: 'Remote advisory, sprints, or technical audits' },
          { label: 'Availability (Sample)', value: 'Open for Q1–Q2 project inquiries' },
        ],
      },
      leader: {
        eyebrow: 'Principal Profile',
        heading: 'Lead Creator & Technical Focus (Sample Profile)',
        body: 'Replace this placeholder biography with your exact experience, shipped systems, open-source work, and domain expertise.',
        highlights: [
          {
            title: 'Architecture & APIs',
            subtitle: 'Backend Reliability',
            badge: 'Core',
            meta: 'Production',
            description:
              'Zero-downtime migrations, clean validation boundaries, and predictable SLAs.',
          },
          {
            title: 'Design Systems & UI',
            subtitle: 'Accessible Frontend',
            badge: 'Craft',
            meta: 'WCAG AA',
            description: 'Responsive component kits with clean keyboard navigation and speed.',
          },
          {
            title: 'Cloud & Observability',
            subtitle: 'DevOps',
            badge: 'Infra',
            meta: 'Automated',
            description: 'Structured logging, telemetry beacons, and reproducible deployments.',
          },
        ],
      },
      catalog: {
        navLabel: 'Work',
        eyebrow: 'Selected Catalog',
        heading: 'Categorized Projects & Capabilities (Sample Showcase)',
        subheading:
          'Filter work by discipline to inspect technical highlights and delivered outcomes.',
        items: [
          {
            title: 'Edge Routing Gateway',
            category: 'Systems',
            badge: 'Case Study',
            description:
              'Hostname rewrite and request isolation layer built for multi-tenant sites.',
          },
          {
            title: 'Streaming Analytics Collector',
            category: 'Systems',
            badge: 'Backend',
            description:
              'Lightweight beacon pipeline with daily rollups and zero third-party cookies.',
          },
          {
            title: 'Visual Block Compiler',
            category: 'Frontend',
            badge: 'Open Tool',
            description: 'Semantic HTML5 and responsive CSS compiler with instant browser preview.',
          },
          {
            title: 'Design Token Matrix',
            category: 'Frontend',
            badge: 'UI Kit',
            description: 'Accessible dark/light primitives shared across web applications.',
          },
          {
            title: 'Zero-Downtime Blob Store',
            category: 'Cloud',
            badge: 'Architecture',
            description:
              'Resilient storage abstraction with quota limits and safe rollback support.',
          },
          {
            title: 'Automated Release Checker',
            category: 'Cloud',
            badge: 'CI/CD',
            description: 'Pre-deploy MIME, security header, and asset integrity verification.',
          },
        ],
      },
      specials: {
        navLabel: 'Highlights',
        eyebrow: 'Featured Releases',
        heading: 'Flagship Engagements (Sample Highlights)',
        body: 'Representative examples of end-to-end delivery from architecture brief to launch.',
        cards: [
          {
            title: 'Platform Re-Architecture',
            subtitle: '6-Week Sprint (Sample)',
            badge: 'Featured',
            meta: 'Lead Role',
            description: 'Consolidated legacy endpoints into strict schema-validated handlers.',
          },
          {
            title: 'Interactive Workspace UI',
            subtitle: 'Design + Code (Sample)',
            badge: 'Product',
            meta: 'Shipped',
            description: 'Built accessible canvas editing, keyboard shortcuts, and live preview.',
          },
          {
            title: 'Deployment Telemetry',
            subtitle: 'Observability (Sample)',
            badge: 'Infra',
            meta: 'Verified',
            description: 'Added structured build logs, error diagnostics, and version rollbacks.',
          },
        ],
      },
      experience: {
        eyebrow: 'How We Work',
        heading: 'Structured Delivery Workflow',
        body: 'Clear weekly cadence and transparent artifacts from kickoff through release.',
        cards: [
          {
            title: 'Discovery & Scope',
            badge: 'Step 01',
            meta: 'Days 1–3',
            description:
              'Audit existing architecture, align on constraints, and define milestones.',
          },
          {
            title: 'Iterative Build & Review',
            badge: 'Step 02',
            meta: 'Weekly',
            description: 'Deliver testable increments with automated checks and live previews.',
          },
          {
            title: 'Launch & Handover',
            badge: 'Step 03',
            meta: 'Production',
            description: 'Verify monitoring, documentation, and smooth team onboarding.',
          },
        ],
      },
      galleryHeading: 'Visual Showcase & Snapshots',
      galleryCaptions: [
        'Analytics Interface Concept',
        'System Architecture Board',
        'Code & Component Craft',
        'Developer Environment',
      ],
      testimonialsHeading: 'Client Feedback (Sample Placeholders)',
      testimonials: [
        {
          quote:
            'Sample testimonial: Thoughtful architecture and crisp communication from day one.',
          author: 'Sample Partner A',
          role: 'Placeholder Quote — Replace with verified reference',
        },
        {
          quote: 'Sample testimonial: Delivered cleanly ahead of schedule with strong tests.',
          author: 'Sample Partner B',
          role: 'Placeholder Quote — Replace with verified reference',
        },
      ],
      hours: {
        eyebrow: 'Availability',
        heading: 'Working Hours & Engagement Windows (Sample)',
        body: 'Typical collaboration schedule; async updates shared daily.',
        rows: [
          { label: 'Monday – Friday', value: '9:00 AM – 6:00 PM (Sample schedule)' },
          { label: 'Response Time', value: 'Within 1–2 business days via inquiry form' },
          { label: 'Engagement Types', value: 'Advisory, Architecture Review, Full Builds' },
        ],
      },
      location: {
        eyebrow: 'Contact Details',
        heading: 'Location & Direct Channels (Sample Placeholders)',
        body: 'Update with your real city, timezone, and preferred contact links.',
        rows: [
          { label: 'Base (Sample)', value: 'Remote Worldwide / Sample City (Update location)' },
          { label: 'Email (Sample)', value: sampleEmail },
          { label: 'Inquiry Phone (Sample)', value: '+1 (555) 010-1900 (Sample placeholder)' },
        ],
      },
      form: {
        navLabel: 'Contact',
        heading: 'Start a Project Inquiry',
        subtext: 'Share your timeline, goals, and technical stack to start a conversation.',
        buttonLabel: 'Send Inquiry',
      },
    };
  }

  const palette: GeneratedSiteSpec['theme'] = {
    primaryColor: '#E5142B',
    accentColor: '#F59E0B',
    backgroundColor: '#0B0B0E',
    surfaceColor: '#121218',
    textColor: '#FFFFFF',
    fontFamily: 'plus-jakarta',
    mode: 'dark',
  };

  return {
    domain,
    formMode: 'contact',
    theme: palette,
    seoTitle: `${cleanName} — ${domain === 'saas' ? 'Modern Platform' : 'Digital Studio'}`,
    seoDescription:
      promptText.slice(0, 180) ||
      `${cleanName}: complete multi-section showcase, categorized offerings, hours, and verified inquiry handling.`,
    brandName: cleanName,
    brandTagline:
      'Built for clarity, dependable service, and seamless visitor interaction from first impression to inquiry.',
    hero: {
      eyebrow:
        domain === 'saas'
          ? 'Platform • Workflows, Security & Scale'
          : 'Featured Showcase • Crafted for Modern Teams',
      headline:
        domain === 'saas'
          ? `Turn complex workflows into calm momentum with ${cleanName}.`
          : `Thoughtful solutions & modern digital experiences by ${cleanName}.`,
      subtext:
        promptText ||
        `Explore categorized offerings, featured highlights, operating hours, and direct inquiry tools for ${cleanName}.`,
      primaryCtaLabel: 'Get Started',
      secondaryCtaLabel: 'Explore Offerings',
    },
    story: {
      eyebrow: 'About Us',
      heading: `Why we built ${cleanName}`,
      body: `${cleanName} combines thoughtful design, clear standards, and responsive support to serve visitors without friction. Whether browsing offerings or submitting a request, every interaction is designed to be straightforward and transparent.\n\n(Sample narrative — replace with your authentic company background in the Visual Builder.)`,
      highlights: [
        {
          label: 'Focus',
          value:
            domain === 'saas' ? 'Speed, privacy & reliability' : 'Client-first service & clarity',
        },
        { label: 'Coverage', value: 'Accessible across desktop, tablet & mobile' },
        { label: 'Support (Sample)', value: 'Direct inquiry logging via CloudNest forms' },
      ],
    },
    leader: {
      eyebrow: 'Leadership Team',
      heading: 'Meet the Team (Sample Profile — Replace with Real Names)',
      body: 'Use this spotlight section to introduce founders, lead specialists, or practitioners and share credentials relevant to your audience.',
      highlights: [
        {
          title: 'Domain Expertise',
          subtitle: 'Dedicated Practice',
          badge: 'Standard',
          meta: 'Verified Copy',
          description: 'Replace with certifications, years in practice, or core methodology.',
        },
        {
          title: 'Tailored Approach',
          subtitle: 'Client Outcomes',
          badge: 'Focus',
          meta: 'Custom Fit',
          description:
            'Clear onboarding steps and transparent expectations before every engagement.',
        },
        {
          title: 'Ongoing Support',
          subtitle: 'Follow-Through',
          badge: 'Care',
          meta: 'Responsive',
          description: 'Consistent communication and clear review of every submitted request.',
        },
      ],
    },
    catalog: {
      navLabel: domain === 'saas' ? 'Features' : 'Services',
      eyebrow: 'Categorized Offerings',
      heading: `Everything Offered at ${cleanName} (Sample Catalog)`,
      subheading: 'Select any category below to filter capabilities, programs, or packages.',
      items: [
        {
          title: 'Core Foundation Suite',
          category: 'Core',
          price: domain === 'saas' ? '$19/mo' : '$95 (Sample)',
          badge: 'Popular',
          description: 'Essential capabilities structured for smooth day-to-day workflows.',
        },
        {
          title: 'Guided Onboarding Session',
          category: 'Core',
          price: 'Included',
          badge: 'Starter',
          description: 'Step-by-step orientation so every visitor or team starts confidently.',
        },
        {
          title: 'Custom Strategy & Planning',
          category: 'Growth',
          price: domain === 'saas' ? '$49/mo' : '$180 (Sample)',
          badge: 'Recommended',
          description: 'Tailored roadmaps, dedicated review, and priority assistance.',
        },
        {
          title: 'Automated Reporting View',
          category: 'Growth',
          badge: 'Analytics',
          description: 'Track key activity metrics cleanly without invasive third-party scripts.',
        },
        {
          title: 'Role & Access Controls',
          category: 'Security',
          badge: 'Protected',
          description: 'Strict schema validation and clean separation of visitor and admin scopes.',
        },
        {
          title: 'Dedicated SLA & Support',
          category: 'Security',
          badge: 'Enterprise',
          description: 'Direct escalation path and structured backup recovery procedures.',
        },
      ],
    },
    specials: {
      navLabel: 'Highlights',
      eyebrow: 'Featured Highlights',
      heading: 'Signature Programs & Highlights (Sample)',
      body: 'Focused offerings tailored for first-time visitors and returning clients.',
      cards: [
        {
          title: 'Quick-Start Package',
          subtitle: 'New Visitors (Sample)',
          badge: 'Highlight',
          meta: 'Flexible',
          description: 'Ideal entry point to evaluate fit and experience core quality.',
        },
        {
          title: 'Seasonal Intensive',
          subtitle: 'Limited Availability (Sample)',
          badge: 'Seasonal',
          meta: 'Curated',
          description: 'Concentrated multi-week focus with structured review milestones.',
        },
        {
          title: 'Team & Group Option',
          subtitle: 'Multi-Seat (Sample)',
          badge: 'Group',
          meta: 'Custom',
          description: 'Coordinated scheduling and tailored deliverables for organizations.',
        },
      ],
    },
    experience: {
      eyebrow: 'Visitor Experience',
      heading: 'What to Expect From First Click to Follow-Up',
      body: 'Every touchpoint is organized around transparency and responsive design.',
      cards: [
        {
          title: 'Clear Discovery',
          badge: '01',
          meta: 'Browse',
          description: 'Filter offerings easily across desktop, tablet, or mobile.',
        },
        {
          title: 'Validated Requests',
          badge: '02',
          meta: 'Submit',
          description: 'Submit inquiries directly through verified CloudNest form endpoints.',
        },
        {
          title: 'Direct Follow-Up',
          badge: '03',
          meta: 'Review',
          description: 'Site owners receive immediate notifications inside their workspace.',
        },
      ],
    },
    galleryHeading: 'Showcase Gallery',
    galleryCaptions: [
      'Featured Workspace & Craft',
      'Collaborative Planning',
      'Core Product Experience',
      'Clean Editorial Aesthetic',
    ],
    testimonialsHeading: 'Testimonials (Sample Placeholders)',
    testimonials: [
      {
        quote: 'Sample testimonial: Clear, reliable experience and thoughtful attention to detail.',
        author: 'Sample Client A',
        role: 'Placeholder Review — Replace with verified feedback',
      },
      {
        quote: 'Sample testimonial: Fast setup, intuitive navigation, and responsive support.',
        author: 'Sample Client B',
        role: 'Placeholder Review — Replace with verified feedback',
      },
    ],
    hours: {
      eyebrow: 'Hours',
      heading: 'Operating Hours (Sample Schedule)',
      body: 'Adjust these sample operating hours to reflect your real service availability.',
      rows: [
        { label: 'Monday – Friday', value: '9:00 AM – 6:00 PM (Sample)' },
        { label: 'Saturday', value: '10:00 AM – 3:00 PM (Sample)' },
        { label: 'Sunday', value: 'Closed (Sample)' },
      ],
    },
    location: {
      eyebrow: 'Location & Contact',
      heading: 'Location & Contact Information (Sample Placeholders)',
      body: 'Replace these sample placeholders with verified contact details before publishing publicly.',
      rows: [
        { label: 'Address (Sample)', value: '200 Example Plaza, Sample City (Update address)' },
        { label: 'Phone (Sample)', value: '+1 (555) 010-3000 (Sample placeholder)' },
        { label: 'Email (Sample)', value: sampleEmail },
      ],
    },
    form: {
      navLabel: 'Contact',
      heading: 'Send an Inquiry',
      subtext: 'Tell us what you are looking for and we will review your message promptly.',
      buttonLabel: 'Send Inquiry',
    },
  };
}

export function buildBuilderDocumentFromSpec(spec: GeneratedSiteSpec): BuilderDocument {
  const photos = CURATED_IMAGES_BY_DOMAIN[spec.domain] ?? CURATED_IMAGES_BY_DOMAIN.general;
  const theme: BuilderTheme = {
    primaryColor: spec.theme.primaryColor,
    accentColor: spec.theme.accentColor,
    backgroundColor: spec.theme.backgroundColor,
    surfaceColor: spec.theme.surfaceColor,
    textColor: spec.theme.textColor,
    fontFamily: spec.theme.fontFamily,
    borderRadius: 'xl',
    mode: spec.theme.mode,
  };

  const navLinks = [
    { label: 'Story', href: '#about' },
    { label: spec.domain === 'restaurant' ? 'Chef' : 'Team', href: '#leader' },
    { label: spec.catalog.navLabel, href: '#features' },
    { label: spec.specials.navLabel, href: '#specials' },
    { label: 'Gallery', href: '#gallery' },
    { label: 'Hours', href: '#hours' },
  ];

  const cleanCard = (card: z.infer<typeof generatedCardSchema>) => ({
    title: card.title,
    ...(card.subtitle ? { subtitle: card.subtitle } : {}),
    ...(card.badge ? { badge: card.badge } : {}),
    ...(card.meta ? { meta: card.meta } : {}),
    description: card.description,
  });

  const blocks: BuilderBlock[] = [
    {
      id: 'blk_nav',
      type: 'navbar',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'sm',
        textAlign: 'left',
        animation: 'none',
      },
      props: {
        brand: spec.brandName,
        links: navLinks,
        ctaLabel: spec.form.navLabel,
        ctaHref: '#contact',
      },
    },
    {
      id: 'blk_hero',
      type: 'hero',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'lg',
        textAlign: 'center',
        animation: 'fade-up',
      },
      props: {
        eyebrow: spec.hero.eyebrow,
        headline: spec.hero.headline,
        subtext: spec.hero.subtext,
        primaryLabel: spec.hero.primaryCtaLabel,
        primaryHref: '#contact',
        secondaryLabel: spec.hero.secondaryCtaLabel,
        secondaryHref: '#features',
        imageUrl: photos.hero,
      },
    },
    {
      id: 'blk_about',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'about',
        eyebrow: spec.story.eyebrow,
        heading: spec.story.heading,
        body: spec.story.body,
        imageUrl: photos.story,
        imageAlt: `${spec.brandName} story visual`,
        details: spec.story.highlights,
      },
    },
    {
      id: 'blk_leader',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'leader',
        eyebrow: spec.leader.eyebrow,
        heading: spec.leader.heading,
        body: spec.leader.body,
        imageUrl: photos.leader,
        imageAlt: `${spec.brandName} leadership visual`,
        cards: spec.leader.highlights.map(cleanCard),
      },
    },
    {
      id: 'blk_catalog',
      type: 'features',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'features',
        eyebrow: spec.catalog.eyebrow,
        heading: spec.catalog.heading,
        subheading: spec.catalog.subheading,
        items: spec.catalog.items.map((item) => ({
          title: item.title,
          category: item.category,
          ...(item.price ? { price: item.price } : {}),
          ...(item.badge ? { badge: item.badge } : {}),
          description: item.description,
          icon: 'none',
        })),
      },
    },
    {
      id: 'blk_specials',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'specials',
        eyebrow: spec.specials.eyebrow,
        heading: spec.specials.heading,
        body: spec.specials.body,
        cards: spec.specials.cards.map(cleanCard),
        ctaLabel: spec.form.buttonLabel,
        ctaHref: '#contact',
      },
    },
    {
      id: 'blk_gallery',
      type: 'gallery',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        heading: spec.galleryHeading,
        items: spec.galleryCaptions.map((caption, idx) => ({
          caption,
          imageUrl: photos.gallery[idx % photos.gallery.length]!,
        })),
      },
    },
    {
      id: 'blk_experience',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'experience',
        eyebrow: spec.experience.eyebrow,
        heading: spec.experience.heading,
        body: spec.experience.body,
        cards: spec.experience.cards.map(cleanCard),
      },
    },
    {
      id: 'blk_testimonials',
      type: 'testimonials',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        heading: spec.testimonialsHeading,
        sampleNotice:
          'Notice: Sample testimonials shown below are clearly marked placeholders. Replace with verified customer feedback before going live.',
        items: spec.testimonials.map((t) => ({
          quote: t.quote,
          author: t.author,
          role: t.role,
          isSample: true,
        })),
      },
    },
    {
      id: 'blk_hours',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'hours',
        eyebrow: spec.hours.eyebrow,
        heading: spec.hours.heading,
        body: spec.hours.body,
        details: spec.hours.rows,
      },
    },
    {
      id: 'blk_location',
      type: 'section',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        sectionId: 'location',
        eyebrow: spec.location.eyebrow,
        heading: spec.location.heading,
        body: spec.location.body,
        details: spec.location.rows,
        ctaLabel: spec.form.buttonLabel,
        ctaHref: '#contact',
      },
    },
    {
      id: 'blk_contact',
      type: 'contact',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'center',
        animation: 'fade-up',
      },
      props: {
        formMode: spec.formMode,
        heading: spec.form.heading,
        subtext: spec.form.subtext,
        buttonLabel: spec.form.buttonLabel,
        recipientEmail: makeSampleEmailHandle(spec.brandName),
      },
    },
    {
      id: 'blk_footer',
      type: 'footer',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'sm',
        textAlign: 'left',
        animation: 'none',
      },
      props: {
        brand: spec.brandName,
        tagline: spec.brandTagline,
        sampleNotice:
          'Contains sample placeholder hours, address, phone, and review copy until customized by the site owner.',
        copyright: `© ${new Date().getFullYear()} ${spec.brandName}. Built & hosted on CloudNest.`,
        links: [
          { label: spec.catalog.navLabel, href: '#features' },
          { label: spec.form.navLabel, href: '#contact' },
        ],
        columns: [
          {
            title: 'Explore',
            links: [
              { label: 'Story', href: '#about' },
              { label: spec.domain === 'restaurant' ? 'Chef' : 'Team', href: '#leader' },
              { label: spec.catalog.navLabel, href: '#features' },
              { label: spec.specials.navLabel, href: '#specials' },
            ],
          },
          {
            title: 'Experience',
            links: [
              { label: 'Gallery', href: '#gallery' },
              { label: 'Atmosphere', href: '#experience' },
              { label: 'Reviews (Sample)', href: '#testimonials' },
            ],
          },
          {
            title: 'Visit & Contact',
            links: [
              { label: 'Opening Hours', href: '#hours' },
              { label: 'Location & Contact', href: '#location' },
              { label: spec.form.heading, href: '#contact' },
            ],
          },
        ],
      },
    },
  ];

  return {
    version: 1,
    theme,
    pages: [
      {
        id: 'page_home',
        name: 'Home',
        path: '/',
        seo: {
          title: spec.seoTitle.slice(0, 100),
          description: spec.seoDescription.slice(0, 240),
          ogImageUrl: '',
        },
        blocks,
      },
    ],
  };
}

function buildGeminiSitePrompt(
  projectName: string,
  userRequirements: string,
  options?: AiSiteGenerationOptions,
): string {
  const domainHint = inferSiteDomain(projectName, userRequirements, options?.category);
  const categoriesPipe = WEBSITE_CATEGORIES.join('|');
  const reqPagesText = options?.requiredPages?.length
    ? `Required Pages: ${options.requiredPages.join(', ')}`
    : 'Required Pages: Home (plus relevant sections)';
  const reqFuncText = options?.requiredFunctionality?.length
    ? `Required Functionality: ${options.requiredFunctionality.join(', ')}`
    : '';
  const designText = [
    options?.designPreference ? `Design Preference: ${options.designPreference}` : '',
    options?.preferredMode && options.preferredMode !== 'auto'
      ? `Color Mode: ${options.preferredMode}`
      : '',
    options?.preferredPrimaryColor ? `Preferred Primary Hex: ${options.preferredPrimaryColor}` : '',
    options?.additionalInstructions ? `Additional Notes: ${options.additionalInstructions}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'You are the CloudNest Website Architecture & Copy Generator.',
    'Generate a complete, multi-section website JSON specification tailored strictly to the project title and user requirements.',
    '',
    'CRITICAL INTEGRITY & SAFETY RULES:',
    '1. NEVER invent real phone numbers, real street addresses, real customer names/reviews, or claim confirmed bookings/real card payments.',
    '2. For any address, phone number, hours, or testimonials not explicitly provided by the user, mark them clearly as sample placeholders (e.g. "(Sample)", "(Sample Placeholder — replace before launch)", "Sample Guest A").',
    '3. Keep text vivid, domain-authentic, concise, and professional. No HTML tags or scripts in text fields.',
    '4. For restaurants/cafes/dining: generate at least 10-12 categorized menu items across 3-4 categories, Chef intro, Specials, Story, Dining Experience, Opening Hours, Location & Contact (Sample), Reservation Form (formMode="reservation"), and 6 gallery captions.',
    '5. Adapt ALL sections, terminology, catalog items (6-12 items across 2-4 categories), formMode ("reservation" for booking/appointment/travel/photography businesses, "contact" otherwise), and hours/location specifically for the chosen industry category (portfolio, ecommerce, education, healthcare, travel, business, saas, event, photography, personal, agency, wellness, general).',
    '6. Return ONLY valid JSON matching this exact TypeScript/Zod structure:',
    `{"domain":"${categoriesPipe}","formMode":"reservation|contact","theme":{"primaryColor":"#RRGGBB","accentColor":"#RRGGBB","backgroundColor":"#RRGGBB","surfaceColor":"#RRGGBB","textColor":"#RRGGBB","fontFamily":"plus-jakarta|inter|mono","mode":"dark|light"},"seoTitle":string,"seoDescription":string,"brandName":string,"brandTagline":string,"hero":{"eyebrow":string,"headline":string,"subtext":string,"primaryCtaLabel":string,"secondaryCtaLabel":string},"story":{"eyebrow":string,"heading":string,"body":string,"highlights":[{"label":string,"value":string}]},"leader":{"eyebrow":string,"heading":string,"body":string,"highlights":[{"title":string,"subtitle":string,"badge":string,"meta":string,"description":string}]},"catalog":{"navLabel":string,"eyebrow":string,"heading":string,"subheading":string,"items":[{"title":string,"category":string,"price":string,"badge":string,"description":string}]},"specials":{"navLabel":string,"eyebrow":string,"heading":string,"body":string,"cards":[{"title":string,"subtitle":string,"badge":string,"meta":string,"description":string}]},"experience":{"eyebrow":string,"heading":string,"body":string,"cards":[{"title":string,"subtitle":string,"badge":string,"meta":string,"description":string}]},"galleryHeading":string,"galleryCaptions":[string],"testimonialsHeading":string,"testimonials":[{"quote":string,"author":string,"role":string}],"hours":{"eyebrow":string,"heading":string,"body":string,"rows":[{"label":string,"value":string}]},"location":{"eyebrow":string,"heading":string,"body":string,"rows":[{"label":string,"value":string}]},"form":{"navLabel":string,"heading":string,"subtext":string,"buttonLabel":string}}`,
    '',
    `Project Title: ${projectName}`,
    `Selected/Detected Category: ${domainHint}`,
    reqPagesText,
    reqFuncText,
    designText,
    `User Requirements / Prompt: ${userRequirements || 'Create a complete, polished multi-section website fitting the project title.'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface GeneratedSiteResult {
  builderDocument: BuilderDocument;
  blueprint: WebsiteBlueprint;
  architecture: ApplicationArchitecture;
  verificationReport: GeneratedAppVerificationReport;
  spec: GeneratedSiteSpec;
  source: 'gemini' | 'fallback';
  modelUsed: string;
}

function clipStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function minClip(val: unknown, minLen: number, maxLen: number, fallback: string): string {
  const out = clipStr(val, maxLen, fallback);
  return out.length >= minLen ? out : fallback;
}

function ensureSampleLabel(value: string, label = 'Sample'): string {
  return /sample|placeholder|example/i.test(value) ? value : `${value} (${label})`;
}

function sanitizeSampleRow(label: string, value: string): string {
  if (/phone|tel|call|address|location|street/i.test(label)) {
    return ensureSampleLabel(value, 'Sample placeholder');
  }
  return value;
}

function safeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function normalizeGeminiSiteSpec(raw: unknown, fallback: GeneratedSiteSpec): GeneratedSiteSpec {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const allowedDomains = new Set<string>(WEBSITE_CATEGORIES);
  const domain =
    typeof obj.domain === 'string' && allowedDomains.has(obj.domain.toLowerCase())
      ? (obj.domain.toLowerCase() as GeneratedSiteSpec['domain'])
      : fallback.domain;

  const formMode =
    obj.formMode === 'reservation' || obj.formMode === 'contact' ? obj.formMode : fallback.formMode;

  const rawTheme =
    obj.theme && typeof obj.theme === 'object' ? (obj.theme as Record<string, unknown>) : {};
  const theme: GeneratedSiteSpec['theme'] = {
    primaryColor: safeHexColor(rawTheme.primaryColor, fallback.theme.primaryColor),
    accentColor: safeHexColor(rawTheme.accentColor, fallback.theme.accentColor),
    backgroundColor: safeHexColor(rawTheme.backgroundColor, fallback.theme.backgroundColor),
    surfaceColor: safeHexColor(rawTheme.surfaceColor, fallback.theme.surfaceColor),
    textColor: safeHexColor(rawTheme.textColor, fallback.theme.textColor),
    fontFamily:
      rawTheme.fontFamily === 'inter' ||
      rawTheme.fontFamily === 'plus-jakarta' ||
      rawTheme.fontFamily === 'mono'
        ? rawTheme.fontFamily
        : fallback.theme.fontFamily,
    mode:
      rawTheme.mode === 'light' || rawTheme.mode === 'dark' ? rawTheme.mode : fallback.theme.mode,
  };

  const rec = (v: unknown) =>
    v && typeof v === 'object' ? (v as Record<string, unknown>) : ({} as Record<string, unknown>);

  const heroObj = rec(obj.hero);
  const storyObj = rec(obj.story);
  const leaderObj = rec(obj.leader);
  const catalogObj = rec(obj.catalog);
  const specialsObj = rec(obj.specials);
  const expObj = rec(obj.experience);
  const hoursObj = rec(obj.hours);
  const locObj = rec(obj.location);
  const formObj = rec(obj.form);

  const normDetails = (
    arr: unknown,
    fb: GeneratedSiteSpec['hours']['rows'],
    minCount = 3,
    maxCount = 6,
  ) => {
    if (!Array.isArray(arr) || arr.length === 0) return fb;
    const mapped = arr
      .map((entry) => {
        const e = rec(entry);
        const label = clipStr(e.label ?? e.day ?? e.name, 50);
        const value = clipStr(e.value ?? e.hours ?? e.text, 160);
        return label && value ? { label, value: sanitizeSampleRow(label, value) } : null;
      })
      .filter((x): x is { label: string; value: string } => x !== null)
      .slice(0, maxCount);
    return mapped.length >= minCount ? mapped : fb;
  };

  const normCards = (
    arr: unknown,
    fb: GeneratedSiteSpec['specials']['cards'],
    minCount = 3,
    maxCount = 4,
  ) => {
    if (!Array.isArray(arr) || arr.length === 0) return fb;
    const mapped = arr
      .map((entry) => {
        const e = rec(entry);
        const title = clipStr(e.title ?? e.name, 90);
        const description = clipStr(e.description ?? e.text ?? e.body, 260);
        if (!title || !description) return null;
        return {
          title,
          description,
          ...(clipStr(e.subtitle, 90) ? { subtitle: clipStr(e.subtitle, 90) } : {}),
          ...(clipStr(e.badge, 32) ? { badge: clipStr(e.badge, 32) } : {}),
          ...(clipStr(e.meta ?? e.price, 32) ? { meta: clipStr(e.meta ?? e.price, 32) } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, maxCount);
    return mapped.length >= minCount ? mapped : fb;
  };

  const normItems = (
    catObj: Record<string, unknown>,
    fb: GeneratedSiteSpec['catalog']['items'],
  ) => {
    let rawItems: unknown[] = Array.isArray(catObj.items) ? catObj.items : [];
    if (rawItems.length === 0 && Array.isArray(catObj.categories)) {
      const flattened: Array<Record<string, unknown>> = [];
      for (const catEntry of catObj.categories) {
        const c = rec(catEntry);
        const catName = clipStr(c.name ?? c.title ?? c.category, 40) || 'Featured';
        if (Array.isArray(c.items)) {
          for (const sub of c.items) {
            flattened.push({ ...rec(sub), category: catName });
          }
        }
      }
      rawItems = flattened;
    }

    const mapped = rawItems
      .map((entry) => {
        const e = rec(entry);
        const title = clipStr(e.title ?? e.name, 90);
        const category = clipStr(e.category, 40) || 'Featured';
        const description = clipStr(e.description ?? e.details, 260);
        if (!title || !description) return null;
        return {
          title,
          category,
          description,
          ...(clipStr(e.price, 32) ? { price: clipStr(e.price, 32) } : {}),
          ...(clipStr(e.badge, 32) ? { badge: clipStr(e.badge, 32) } : {}),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 16);
    return mapped.length >= 6 ? mapped : fb;
  };

  const normTestimonials = (arr: unknown, fb: GeneratedSiteSpec['testimonials']) => {
    if (!Array.isArray(arr) || arr.length === 0) return fb;
    const mapped = arr
      .map((entry, idx) => {
        const e = rec(entry);
        const quote = clipStr(e.quote ?? e.text, 280);
        const rawRole = clipStr(e.role, 80) || 'Placeholder Review';
        if (quote.length < 5) return null;
        return {
          quote: ensureSampleLabel(quote, 'Sample'),
          author: `Sample Guest ${String.fromCharCode(65 + idx)}`,
          role: ensureSampleLabel(rawRole, 'Sample Placeholder'),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 3);
    return mapped.length >= 2 ? mapped : fb;
  };

  const galleryCaps = Array.isArray(obj.galleryCaptions)
    ? obj.galleryCaptions
        .map((c) => clipStr(c, 80))
        .filter((s) => s.length >= 2)
        .slice(0, 6)
    : [];

  return generatedSiteSpecSchema.parse({
    domain,
    formMode,
    theme,
    seoTitle: minClip(obj.seoTitle, 2, 100, fallback.seoTitle),
    seoDescription: minClip(obj.seoDescription, 5, 220, fallback.seoDescription),
    brandName: minClip(obj.brandName, 2, 60, fallback.brandName),
    brandTagline: minClip(obj.brandTagline, 5, 180, fallback.brandTagline),
    hero: {
      eyebrow: minClip(heroObj.eyebrow, 2, 80, fallback.hero.eyebrow),
      headline: minClip(heroObj.headline, 4, 140, fallback.hero.headline),
      subtext: minClip(heroObj.subtext, 10, 280, fallback.hero.subtext),
      primaryCtaLabel: minClip(heroObj.primaryCtaLabel, 2, 36, fallback.hero.primaryCtaLabel),
      secondaryCtaLabel: minClip(heroObj.secondaryCtaLabel, 2, 36, fallback.hero.secondaryCtaLabel),
    },
    story: {
      eyebrow: clipStr(storyObj.eyebrow, 60, fallback.story.eyebrow),
      heading: minClip(storyObj.heading, 2, 100, fallback.story.heading),
      body: minClip(storyObj.body ?? storyObj.content, 20, 700, fallback.story.body),
      highlights: normDetails(storyObj.highlights, fallback.story.highlights, 2, 4),
    },
    leader: {
      eyebrow: clipStr(leaderObj.eyebrow, 60, fallback.leader.eyebrow),
      heading: minClip(leaderObj.heading ?? leaderObj.name, 2, 100, fallback.leader.heading),
      body: minClip(leaderObj.body ?? leaderObj.bio, 20, 700, fallback.leader.body),
      highlights: normCards(leaderObj.highlights, fallback.leader.highlights, 2, 3),
    },
    catalog: {
      navLabel: minClip(catalogObj.navLabel, 2, 24, fallback.catalog.navLabel),
      eyebrow: clipStr(catalogObj.eyebrow, 60, fallback.catalog.eyebrow),
      heading: minClip(catalogObj.heading, 2, 100, fallback.catalog.heading),
      subheading: clipStr(catalogObj.subheading, 220, fallback.catalog.subheading),
      items: normItems(catalogObj, fallback.catalog.items),
    },
    specials: {
      navLabel: minClip(specialsObj.navLabel, 2, 24, fallback.specials.navLabel),
      eyebrow: clipStr(specialsObj.eyebrow, 60, fallback.specials.eyebrow),
      heading: minClip(specialsObj.heading, 2, 100, fallback.specials.heading),
      body: clipStr(specialsObj.body, 260, fallback.specials.body),
      cards: normCards(specialsObj.cards, fallback.specials.cards, 3, 4),
    },
    experience: {
      eyebrow: clipStr(expObj.eyebrow, 60, fallback.experience.eyebrow),
      heading: minClip(expObj.heading, 2, 100, fallback.experience.heading),
      body: clipStr(expObj.body, 260, fallback.experience.body),
      cards: normCards(expObj.cards, fallback.experience.cards, 3, 4),
    },
    galleryHeading: minClip(obj.galleryHeading, 2, 80, fallback.galleryHeading),
    galleryCaptions: galleryCaps.length >= 4 ? galleryCaps : fallback.galleryCaptions,
    testimonialsHeading: minClip(obj.testimonialsHeading, 2, 80, fallback.testimonialsHeading),
    testimonials: normTestimonials(obj.testimonials, fallback.testimonials),
    hours: {
      eyebrow: clipStr(hoursObj.eyebrow, 60, fallback.hours.eyebrow),
      heading: minClip(hoursObj.heading, 2, 80, fallback.hours.heading),
      body: clipStr(hoursObj.body, 220, fallback.hours.body),
      rows: normDetails(hoursObj.rows, fallback.hours.rows, 3, 6),
    },
    location: {
      eyebrow: clipStr(locObj.eyebrow, 60, fallback.location.eyebrow),
      heading: minClip(locObj.heading, 2, 80, fallback.location.heading),
      body: clipStr(locObj.body, 240, fallback.location.body),
      rows: normDetails(locObj.rows, fallback.location.rows, 3, 5),
    },
    form: {
      navLabel: minClip(formObj.navLabel, 2, 24, fallback.form.navLabel),
      heading: minClip(formObj.heading, 2, 90, fallback.form.heading),
      subtext: clipStr(formObj.subtext, 220, fallback.form.subtext),
      buttonLabel: minClip(formObj.buttonLabel, 2, 36, fallback.form.buttonLabel),
    },
  });
}

export async function generateWebsiteBuilderWithAi(params: {
  projectName: string;
  projectSlug?: string;
  prompt?: string;
  options?: AiSiteGenerationOptions;
  apiKey?: string;
  model?: string;
}): Promise<GeneratedSiteResult> {
  const cleanName = params.projectName.trim() || 'CloudNest Site';
  const resolvedSlug =
    params.projectSlug?.trim() ||
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    'cloudnest-app';
  const cleanPrompt = [params.prompt ?? '', params.options?.additionalInstructions ?? '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
  const fallbackSpec = buildDeterministicSiteSpec({
    projectName: cleanName,
    prompt: cleanPrompt,
    category: params.options?.category,
  });
  const apiKey = params.apiKey?.trim();
  const model = params.model?.trim() || 'gemini-2.5-flash-lite';

  const finalize = (
    spec: GeneratedSiteSpec,
    source: 'gemini' | 'fallback',
    modelUsed: string,
  ): GeneratedSiteResult => {
    const architecture = buildApplicationArchitectureFromTitle({
      projectTitle: cleanName,
      slugPlaceholder: resolvedSlug,
      optionalPrompt: cleanPrompt,
      explicitCategory: params.options?.category,
      preferredPrimaryColor: params.options?.preferredPrimaryColor,
      preferredMode: params.options?.preferredMode,
    });

    const baseDoc = buildBuilderDocumentFromSpec(spec);
    const enrichedDoc = applyGenerationOverridesAndPages(baseDoc, spec, params.options);

    const catalogEntity = architecture.databaseSchema.find(
      (e) => e.name === architecture.primaryCatalogEntity,
    );
    const subEntity = architecture.databaseSchema.find(
      (e) => e.name === architecture.primarySubmissionEntity,
    );
    const supportsCoupons =
      architecture.domain === 'restaurant' || architecture.domain === 'ecommerce';

    const makePortalBlock = (initialMode: 'user' | 'admin', blockId: string): BuilderBlock => ({
      id: blockId,
      type: 'app_portal',
      style: {
        backgroundColor: '',
        textColor: '',
        accentColor: '',
        paddingY: 'md',
        textAlign: 'left',
        animation: 'fade-up',
      },
      props: {
        slug: resolvedSlug,
        title: `${cleanName} — Interactive Portal`,
        catalogEntity: architecture.primaryCatalogEntity,
        catalogLabel: catalogEntity?.label ?? 'Catalog',
        submissionEntity: architecture.primarySubmissionEntity,
        submissionLabel: subEntity?.label ?? 'Submissions',
        actionButtonLabel: architecture.actionButtonLabel,
        submissionFormHeading: architecture.submissionFormHeading,
        workflowStatuses: architecture.workflowStatuses,
        supportsCoupons,
        seedCatalog: catalogEntity?.seedRecords ?? [],
        initialMode,
      },
    });

    const homePage = enrichedDoc.pages[0]!;
    const homeBlocks = [...homePage.blocks];
    const heroIdx = homeBlocks.findIndex((b) => b.type === 'hero');
    const portalInsertIdx = heroIdx >= 0 ? heroIdx + 1 : 1;
    homeBlocks.splice(portalInsertIdx, 0, makePortalBlock('user', 'blk_app_portal'));

    // Ensure top navbar includes direct links to interactive portal & admin console
    const updatedHomeBlocks = homeBlocks.map((b) => {
      if (b.type !== 'navbar') return b;
      const existingLinks = Array.isArray(b.props.links)
        ? (b.props.links as Array<{ label: string; href: string }>)
        : [];
      const hasPortal = existingLinks.some((l) => l.href === '#portal' || l.href === '/portal');
      return {
        ...b,
        props: {
          ...b.props,
          links: hasPortal
            ? existingLinks
            : [
                { label: catalogEntity?.label.split(' ')[0] ?? 'Portal', href: '#portal' },
                ...existingLinks.slice(0, 3),
                { label: 'Admin', href: '/admin' },
              ],
        },
      };
    });

    const existingPaths = new Set(enrichedDoc.pages.map((p) => p.path));
    const navBlockTemplate = structuredClone(updatedHomeBlocks[0]!);
    const footerBlockTemplate = structuredClone(
      updatedHomeBlocks[updatedHomeBlocks.length - 1] ?? updatedHomeBlocks[0]!,
    );

    const extraRolePages = architecture.pages
      .filter((p) => !existingPaths.has(p.path))
      .map((p) => ({
        id: p.id,
        name: p.name,
        path: p.path,
        seo: {
          title: `${cleanName} — ${p.name}`,
          description: p.purpose,
          ogImageUrl: '',
        },
        blocks: [
          { ...structuredClone(navBlockTemplate), id: `${p.id}_nav` },
          makePortalBlock(p.path === '/admin' ? 'admin' : 'user', `${p.id}_portal`),
          { ...structuredClone(footerBlockTemplate), id: `${p.id}_footer` },
        ],
      }));

    const builderDocument: BuilderDocument = {
      ...enrichedDoc,
      pages: [
        { ...homePage, blocks: updatedHomeBlocks },
        ...enrichedDoc.pages.slice(1),
        ...extraRolePages,
      ],
    };

    const blueprint = buildWebsiteBlueprintFromSpec(spec, params.options);
    const compiledFiles = compileBuilderToFiles(builderDocument);
    const verificationReport = runGeneratedApplicationVerification({
      architecture,
      files: compiledFiles,
    });

    return {
      builderDocument,
      blueprint,
      architecture,
      verificationReport,
      spec,
      source,
      modelUsed,
    };
  };

  if (!apiKey) {
    return finalize(fallbackSpec, 'fallback', 'deterministic-blueprint');
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: buildGeminiSitePrompt(cleanName, cleanPrompt, params.options) }],
          },
        ],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 6144,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(35_000),
    });

    if (!response.ok) {
      return finalize(fallbackSpec, 'fallback', 'deterministic-blueprint');
    }

    const rawBody = (await response.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    } | null;
    const rawText = rawBody?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) {
      return finalize(fallbackSpec, 'fallback', 'deterministic-blueprint');
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsedJson = JSON.parse(cleanedJson) as unknown;
    const validatedSpec = normalizeGeminiSiteSpec(parsedJson, fallbackSpec);

    return finalize(validatedSpec, 'gemini', model);
  } catch {
    return finalize(fallbackSpec, 'fallback', 'deterministic-blueprint');
  }
}

/** Regenerates one targeted section block using AI/blueprint rules without overwriting other blocks. */
export async function regenerateBuilderSectionWithAi(params: {
  projectName: string;
  sectionId: string;
  instructions: string;
  currentDocument: BuilderDocument;
  apiKey?: string;
  model?: string;
}): Promise<{ block: BuilderBlock; source: 'gemini' | 'fallback'; modelUsed: string }> {
  const generated = await generateWebsiteBuilderWithAi({
    projectName: params.projectName,
    prompt: params.instructions,
    apiKey: params.apiKey,
    model: params.model,
  });

  const targetBlock =
    params.currentDocument.pages.flatMap((p) => p.blocks).find((b) => b.id === params.sectionId) ??
    null;

  const freshBlocks = generated.builderDocument.pages[0]?.blocks ?? [];
  const matchedFresh =
    freshBlocks.find((b) => b.id === params.sectionId) ??
    (targetBlock ? freshBlocks.find((b) => b.type === targetBlock.type) : null) ??
    freshBlocks[1] ??
    freshBlocks[0]!;

  return {
    block: {
      ...structuredClone(matchedFresh),
      id: targetBlock?.id ?? matchedFresh.id,
      style: targetBlock?.style ?? matchedFresh.style,
    },
    source: generated.source,
    modelUsed: generated.modelUsed,
  };
}

/** Canonical rich multi-section restaurant BuilderDocument used by the Saffron & Ember template. */
export function buildRichSaffronEmberBuilderState(): BuilderDocument {
  const spec = buildDeterministicSiteSpec({
    projectName: 'Saffron & Ember',
    prompt:
      'Wood-fired seasonal kitchen offering open-hearth cuisine, categorized menu (starters, mains, desserts, drinks), chef tasting specials, gallery, dining room experience, opening hours, sample location & table reservation requests.',
  });
  return buildBuilderDocumentFromSpec(spec);
}
