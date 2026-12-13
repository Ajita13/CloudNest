export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  iconName: 'wand' | 'zap' | 'github' | 'globe' | 'barChart' | 'shield';
  tag: string;
}

export interface HowItWorksStep {
  step: string;
  title: string;
  description: string;
  detail: string;
}

export interface TemplatePreviewItem {
  id: string;
  name: string;
  category: string;
  slug: string;
  description: string;
  accentFrom: string;
  accentTo: string;
  sections: string[];
}

export interface PricingTier {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  popular?: boolean;
  ctaLabel: string;
  features: string[];
}

export interface TestimonialItem {
  name: string;
  role: string;
  company: string;
  quote: string;
  initials: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const TECH_STACK_LOGOS = [
  'Next.js 14',
  'Firebase Auth',
  'Cloud Firestore',
  'Firebase Storage',
  'TypeScript',
  'Tailwind CSS',
];

export const LANDING_FEATURES: FeatureItem[] = [
  {
    id: 'visual-builder',
    title: 'Visual Block Builder',
    description:
      'Compose hero sections, feature grids, pricing, and CTAs with live mobile/tablet/desktop previews.',
    iconName: 'wand',
    tag: 'No-code + SEO',
  },
  {
    id: 'instant-deploy',
    title: 'One-Click Cloud Deploy',
    description:
      'Every publish creates an immutable versioned snapshot on Firebase Storage with instant rollback.',
    iconName: 'zap',
    tag: '< 2s publish',
  },
  {
    id: 'zip-github',
    title: 'ZIP & GitHub Importer',
    description:
      'Drop a static build ZIP or connect any GitHub repository branch—sanitized and hosted automatically.',
    iconName: 'github',
    tag: 'Code friendly',
  },
  {
    id: 'custom-domains',
    title: 'Subdomains & Custom Domains',
    description:
      'Launch immediately on <slug>.cloudnest.app or bind your own domain with guided DNS verification.',
    iconName: 'globe',
    tag: 'Auto SSL',
  },
  {
    id: 'analytics',
    title: 'Privacy-First Analytics',
    description:
      'Track daily pageviews, unique visitors, top paths, referrers, and device splits without heavy trackers.',
    iconName: 'barChart',
    tag: 'Real-time',
  },
  {
    id: 'security',
    title: 'Google Auth & Owner Isolation',
    description:
      'Backed by Firebase Auth, httpOnly session cookies, Zod contracts, and strict per-owner rules.',
    iconName: 'shield',
    tag: 'Zero-trust',
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    step: '01',
    title: 'Sign in & claim your slug',
    description:
      'Authenticate in one click with Google and reserve your unique <slug>.cloudnest.app namespace.',
    detail: 'Atomic slug lock in Firestore',
  },
  {
    step: '02',
    title: 'Create visually or import code',
    description:
      'Start from a curated template, drag blocks in the visual editor, upload a ZIP, or import from GitHub.',
    detail: 'Templates • Visual Canvas • ZIP • GitHub',
  },
  {
    step: '03',
    title: 'Publish & monitor live traffic',
    description:
      'Deploy an immutable bundle to Firebase Storage, verify custom domains, and watch live analytics.',
    detail: 'Instant SSL + 1-click version rollback',
  },
];

export const TERMINAL_LINES = [
  { text: '$ cloudnest deploy --project aurora-studio', tone: 'command' as const },
  { text: '✓ Authenticated as krish@cloudnest.dev (Google)', tone: 'muted' as const },
  { text: '✓ Validating 14 files with Zod manifest schema...', tone: 'muted' as const },
  {
    text: '→ Uploading static bundle to gs://cloudnest/sites/aurora-studio/v12',
    tone: 'info' as const,
  },
  { text: '✓ Atomic pointer flipped: /s/aurora-studio -> v12 (1.4s)', tone: 'success' as const },
  { text: '🚀 Live at https://aurora-studio.cloudnest.app', tone: 'highlight' as const },
];

export const TEMPLATE_PREVIEWS: TemplatePreviewItem[] = [
  {
    id: 'saas-launch',
    name: 'Nebula SaaS Launch',
    category: 'SaaS',
    slug: 'nebula-saas',
    description:
      'High-conversion product landing page with gradient hero, bento features, and pricing.',
    accentFrom: 'from-[#0B0B0E]',
    accentTo: 'to-[#E5142B]',
    sections: ['Gradient Hero', 'Feature Bento', 'Pricing Matrix'],
  },
  {
    id: 'dev-portfolio',
    name: 'Monolith Dev Portfolio',
    category: 'Portfolio',
    slug: 'alex-dev',
    description:
      'Minimalist dark engineering showcase with case studies, stack badges, and contact CTA.',
    accentFrom: 'from-[#101014]',
    accentTo: 'to-[#2A2A30]',
    sections: ['Intro Bio', 'Project Grid', 'Timeline'],
  },
  {
    id: 'link-hub',
    name: 'Pulse Creator Hub',
    category: 'Bio & Links',
    slug: 'pulse-links',
    description:
      'Mobile-first link-in-bio page with glass cards, newsletter capture, and social pills.',
    accentFrom: 'from-[#C20F23]',
    accentTo: 'to-[#0B0B0E]',
    sections: ['Profile Header', 'Link Stack', 'Subscribe Card'],
  },
  {
    id: 'docs-portal',
    name: 'Orbit Docs & Changelog',
    category: 'Documentation',
    slug: 'orbit-docs',
    description: 'Clean technical documentation hub with search bar, API cards, and release notes.',
    accentFrom: 'from-[#0B0B0E]',
    accentTo: 'to-[#4A4A52]',
    sections: ['Quickstart', 'API Reference', 'Changelog'],
  },
];

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Everything you need to launch personal sites and experiments.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    ctaLabel: 'Start Free',
    features: [
      'Up to 5 cloud projects',
      'Instant /s/<slug> & .cloudnest.app URL',
      'Visual builder & all starter templates',
      '500 MB cloud asset storage quota',
      '1 custom domain + version rollback',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'For creators and indie makers shipping multiple live products.',
    monthlyPrice: 19,
    yearlyPrice: 19,
    popular: true,
    ctaLabel: 'Upgrade to Pro',
    features: [
      'Up to 100 projects & unlimited deployments',
      'Up to 10 custom domains with auto SSL',
      'GitHub repo auto-import & ZIP bundles',
      '10 GB storage + personal API keys',
      'Cookie-free analytics & form lead exports',
    ],
  },
  {
    id: 'team',
    name: 'Team',
    description: 'High-volume studio workspaces, higher quotas, and dedicated routing.',
    monthlyPrice: 49,
    yearlyPrice: 49,
    ctaLabel: 'Choose Team',
    features: [
      'Up to 500 projects',
      '50 custom domains & wildcard subdomains',
      '50 GB storage + full audit activity logs',
      'Full API access & priority builds',
      'AI Deployment Assistant & site generator',
    ],
  },
];

export const TESTIMONIALS: TestimonialItem[] = [
  {
    name: 'Aarav Mehta',
    role: 'Indie Product Designer',
    company: 'PixelCraft',
    quote:
      'I went from a static Figma export to a live https://aarav.cloudnest.app portfolio in under three minutes—no CI YAML required.',
    initials: 'AM',
  },
  {
    name: 'Elena Rostova',
    role: 'Full-Stack Engineer',
    company: 'VectorLabs',
    quote:
      'Having visual blocks, ZIP drops, and GitHub imports under one Firebase-backed roof makes spinning up micro-sites effortless.',
    initials: 'ER',
  },
  {
    name: 'Marcus Chen',
    role: 'Founder',
    company: 'LaunchKit',
    quote:
      'Atomic version rollbacks saved our launch day when we pushed a broken copy edit—one click restored v7 instantaneously.',
    initials: 'MC',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-url',
    question: 'How do CloudNest URLs work locally and in production?',
    answer:
      'Every project reserves a unique slug in Firestore. In production, requests to https://<slug>.cloudnest.app are rewritten by Next.js middleware directly to your active deployment; locally, your site is immediately reachable at /s/<slug>.',
  },
  {
    id: 'faq-import',
    question: 'Can I upload my own HTML/CSS/JS site instead of using the visual builder?',
    answer:
      'Yes. You can start from a curated template, compose blocks in the visual builder, upload a static ZIP bundle, or import a public/connected GitHub repository.',
  },
  {
    id: 'faq-rollback',
    question: 'What happens when I redeploy a live site?',
    answer:
      'Each deploy creates a new immutable deployment version in Firebase Storage. If anything looks off, you can promote any previous version back to active in one click.',
  },
  {
    id: 'faq-domains',
    question: 'Do custom domains include SSL and DNS verification?',
    answer:
      'Yes. CloudNest generates a TXT verification token and CNAME target for every custom domain so you can verify ownership and serve traffic securely.',
  },
];
