import argon2 from 'argon2';
import { PrismaClient, FrameworkPreset, ProjectSourceType, GlobalRole } from '@prisma/client';

const prisma = new PrismaClient();

export const SEED_PLANS = [
  {
    slug: 'free',
    name: 'Free',
    monthlyPriceCents: 0,
    maxProjects: 3,
    maxConcurrentBuilds: 1,
    maxStorageMb: 250,
    maxBandwidthMb: 5120,
    maxCustomDomains: 1,
    maxTeamMembers: 1,
  },
  {
    slug: 'pro',
    name: 'Pro',
    monthlyPriceCents: 1900,
    maxProjects: 50,
    maxConcurrentBuilds: 5,
    maxStorageMb: 10240,
    maxBandwidthMb: 102400,
    maxCustomDomains: 25,
    maxTeamMembers: 15,
  },
];

export const SEED_TEMPLATES = [
  {
    slug: 'portfolio',
    name: 'Developer Portfolio',
    category: 'Portfolio',
    description:
      'Modern dark hero, featured engineering case studies, skills matrix, and contact form.',
    thumbnailUrl: '/templates/portfolio.svg',
    blocksJson: { sections: ['navbar', 'hero', 'projects', 'skills', 'contact', 'footer'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Alex Rivera — Portfolio</title><link rel="stylesheet" href="./styles.css"/></head><body><header class="nav"><div class="brand">Alex.dev</div><nav><a href="#projects">Projects</a><a href="#contact">Contact</a></nav></header><main class="hero"><span class="pill">Available for Cloud & Full-Stack Roles</span><h1>Building resilient cloud systems & crisp web interfaces.</h1><p>Full-stack engineer focused on TypeScript, distributed queues, and developer tooling.</p><a class="cta" href="#projects">View Projects</a></main><section id="projects" class="grid"><article class="card"><h3>Edge Gateway</h3><p>Wildcard TLS routing and instant cache invalidation.</p></article><article class="card"><h3>Queue Runner</h3><p>Container-isolated build workers with live log streaming.</p></article></section></body></html>`,
      'styles.css': `*{box-sizing:border-box;margin:0;padding:0}body{font-family:system-ui,sans-serif;background:#070b1a;color:#f1f5f9;line-height:1.6;padding:2rem}.nav{display:flex;justify-content:space-between;max-width:960px;margin:0 auto 4rem}.nav a{color:#94a3b8;text-decoration:none;margin-left:1.5rem}.hero{max-width:720px;margin:0 auto 4rem}.pill{display:inline-block;padding:.25rem .75rem;border-radius:999px;background:#1e1b4b;color:#a5b4fc;font-size:.8rem;margin-bottom:1rem}h1{font-size:2.75rem;line-height:1.15;margin-bottom:1rem}.cta{display:inline-block;margin-top:1.5rem;padding:.75rem 1.5rem;border-radius:.75rem;background:linear-gradient(135deg,#4f46e5,#06b6d4);color:#fff;text-decoration:none;font-weight:600}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:1.25rem;max-width:960px;margin:0 auto}.card{padding:1.5rem;border-radius:1rem;border:1px solid #1e293b;background:#0f172a}`,
    },
  },
  {
    slug: 'blog',
    name: 'Editorial Tech Blog',
    category: 'Blog',
    description:
      'Clean typography-first article index with reading-time tags and newsletter signup.',
    thumbnailUrl: '/templates/blog.svg',
    blocksJson: { sections: ['navbar', 'hero', 'articles', 'newsletter', 'footer'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Field Notes — Blog</title><link rel="stylesheet" href="./styles.css"/></head><body><main class="wrap"><h1>Field Notes</h1><p class="lead">Essays on cloud infrastructure, developer experience, and systems design.</p><article class="post"><time>Nov 2026</time><h2>Zero-Downtime Static Deploys</h2><p>How atomic object-storage pointers eliminate broken mid-deploy assets.</p></article></main></body></html>`,
      'styles.css': `body{font-family:Georgia,serif;background:#090d16;color:#e2e8f0;padding:3rem 1.5rem}.wrap{max-width:680px;margin:0 auto}.lead{color:#94a3b8;margin:.5rem 0 2.5rem}.post{padding:1.5rem;border-top:1px solid #1e293b}time{font-size:.8rem;color:#38bdf8}`,
    },
  },
  {
    slug: 'landing-page',
    name: 'SaaS Product Launch',
    category: 'Landing Page',
    description:
      'High-converting product hero, feature bento grid, pricing tiers, and waitlist form.',
    thumbnailUrl: '/templates/landing.svg',
    blocksJson: { sections: ['navbar', 'hero', 'features', 'pricing', 'forms', 'footer'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>PulseFlow — Launch</title><link rel="stylesheet" href="./styles.css"/></head><body><section class="hero"><h1>Ship faster with real-time observability.</h1><p>Unified metrics, logs, and alerts in under five minutes.</p></section></body></html>`,
      'styles.css': `body{font-family:system-ui,sans-serif;background:#040714;color:#f8fafc;text-align:center;padding:5rem 1.5rem}h1{font-size:3rem;max-width:720px;margin:0 auto 1rem}p{color:#94a3b8}`,
    },
  },
  {
    slug: 'storefront',
    name: 'Digital Creator Storefront',
    category: 'Storefront',
    description:
      'Showcase digital products, templates, or merch with feature callouts and order form.',
    thumbnailUrl: '/templates/storefront.svg',
    blocksJson: { sections: ['navbar', 'hero', 'gallery', 'pricing', 'footer'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Studio Goods</title><link rel="stylesheet" href="./styles.css"/></head><body><main class="container"><h1>Studio Goods</h1><p>Curated icon sets, UI kits, and sound packs for creators.</p></main></body></html>`,
      'styles.css': `body{font-family:system-ui,sans-serif;background:#0a0a0f;color:#fafafa;padding:3rem}.container{max-width:900px;margin:0 auto}`,
    },
  },
  {
    slug: 'docs',
    name: 'Product Documentation',
    category: 'Docs',
    description: 'Two-column sidebar navigation, quickstart guide, and code snippet callouts.',
    thumbnailUrl: '/templates/docs.svg',
    blocksJson: { sections: ['navbar', 'sidebar', 'article', 'footer'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Docs Starter</title><link rel="stylesheet" href="./styles.css"/></head><body><main class="docs"><h1>Quickstart Guide</h1><pre><code>npx create-cloud-site my-app</code></pre></main></body></html>`,
      'styles.css': `body{font-family:system-ui,sans-serif;background:#080c18;color:#e2e8f0;padding:3rem}.docs{max-width:760px;margin:0 auto}pre{margin-top:1rem;padding:1rem;background:#0f172a;border-radius:.75rem;border:1px solid #1e293b}`,
    },
  },
  {
    slug: 'link-in-bio',
    name: 'Creator Link-in-Bio',
    category: 'Link in Bio',
    description:
      'Mobile-first personal link hub with profile avatar, social buttons, and newsletter capture.',
    thumbnailUrl: '/templates/link-in-bio.svg',
    blocksJson: { sections: ['profile', 'links', 'forms'] },
    filesJson: {
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>@alexbuilds</title><link rel="stylesheet" href="./styles.css"/></head><body><main class="bio"><h1>@alexbuilds</h1><p>Cloud Architect & Maker</p><a href="#">GitHub</a><a href="#">Portfolio</a><a href="#">YouTube</a></main></body></html>`,
      'styles.css': `body{font-family:system-ui,sans-serif;background:#050816;color:#f8fafc;display:grid;place-items:center;min-height:100vh}.bio{width:100%;max-width:380px;text-align:center;display:flex;flex-direction:column;gap:.75rem}.bio a{padding:.9rem;border-radius:.9rem;background:#111827;border:1px solid #1f2937;color:#e5e7eb;text-decoration:none}`,
    },
  },
];

async function main() {
  for (const plan of SEED_PLANS) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      update: plan,
      create: plan,
    });
  }

  for (const tpl of SEED_TEMPLATES) {
    await prisma.template.upsert({
      where: { slug: tpl.slug },
      update: tpl,
      create: tpl,
    });
  }

  const proPlan = await prisma.plan.findUniqueOrThrow({ where: { slug: 'pro' } });
  const portfolioTemplate = await prisma.template.findUniqueOrThrow({
    where: { slug: 'portfolio' },
  });

  const demoPasswordHash = await argon2.hash('CloudNestDemo!2026', { type: argon2.argon2id });
  const adminPasswordHash = await argon2.hash('CloudNestAdmin!2026', { type: argon2.argon2id });

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@cloudnest.app' },
    update: { name: 'Alex Rivera', emailVerifiedAt: new Date() },
    create: {
      email: 'demo@cloudnest.app',
      name: 'Alex Rivera',
      passwordHash: demoPasswordHash,
      role: GlobalRole.USER,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@cloudnest.app' },
    update: { role: GlobalRole.ADMIN, emailVerifiedAt: new Date() },
    create: {
      email: 'admin@cloudnest.app',
      name: 'CloudNest Admin',
      passwordHash: adminPasswordHash,
      role: GlobalRole.ADMIN,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.subscription.upsert({
    where: { userId: demoUser.id },
    update: { planId: proPlan.id },
    create: {
      userId: demoUser.id,
      planId: proPlan.id,
      provider: 'mock',
    },
  });

  const sampleProject = await prisma.project.upsert({
    where: { subdomain: 'alex-portfolio' },
    update: { name: 'Alex Portfolio' },
    create: {
      ownerId: demoUser.id,
      templateId: portfolioTemplate.id,
      name: 'Alex Portfolio',
      slug: 'alex-portfolio',
      subdomain: 'alex-portfolio',
      framework: FrameworkPreset.STATIC,
      sourceType: ProjectSourceType.TEMPLATE,
      outputDirectory: '.',
    },
  });

  const files = portfolioTemplate.filesJson as Record<string, string>;
  for (const [filePath, content] of Object.entries(files)) {
    const mimeType = filePath.endsWith('.css') ? 'text/css' : 'text/html';
    await prisma.projectFile.upsert({
      where: { projectId_path: { projectId: sampleProject.id, path: filePath } },
      update: { content, mimeType, sizeBytes: Buffer.byteLength(content, 'utf8') },
      create: {
        projectId: sampleProject.id,
        path: filePath,
        content,
        mimeType,
        sizeBytes: Buffer.byteLength(content, 'utf8'),
      },
    });
  }

  console.log(
    'CloudNest seed completed: 2 plans, 6 templates, demo & admin users, 1 sample project.',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
