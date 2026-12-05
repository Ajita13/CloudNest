import type { BuilderBlock, BuilderDocument, BuilderPage, BuilderTheme } from '@/lib/builder/types';

export interface CompiledBuilderFile {
  relativePath: string;
  content: string;
}

export function escapeHtml(value: unknown): string {
  const str = typeof value === 'string' ? value : String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHref(rawUrl: unknown, fallback = '#'): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  ) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeColor(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

export function pagePathToFilePath(pagePath: string): string {
  const cleaned = pagePath.replace(/^\/+|\/+$/g, '');
  if (!cleaned) return 'index.html';
  return `${cleaned}.html`;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function buildStylesheet(theme: BuilderTheme): string {
  const primary = sanitizeColor(theme.primaryColor, '#3B82F6');
  const accent = sanitizeColor(theme.accentColor, '#8B5CF6');
  const isLight = theme.mode === 'light';
  const bg = sanitizeColor(theme.backgroundColor, isLight ? '#F8FAFC' : '#06091A');
  const surface = sanitizeColor(theme.surfaceColor, isLight ? '#FFFFFF' : '#0F172A');
  const text = sanitizeColor(theme.textColor, isLight ? '#0F172A' : '#F8FAFC');
  const muted = isLight ? '#475569' : '#94A3B8';
  const border = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(129, 140, 248, 0.2)';
  const radius =
    theme.borderRadius === 'md' ? '10px' : theme.borderRadius === 'xl' ? '14px' : '18px';
  const fontStack =
    theme.fontFamily === 'plus-jakarta'
      ? "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif"
      : theme.fontFamily === 'mono'
        ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
        : "'Inter', system-ui, -apple-system, sans-serif";

  return `:root {
  --cn-primary: ${primary};
  --cn-accent: ${accent};
  --cn-bg: ${bg};
  --cn-surface: ${surface};
  --cn-text: ${text};
  --cn-muted: ${muted};
  --cn-border: ${border};
  --cn-radius: ${radius};
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: ${fontStack};
  background-color: var(--cn-bg);
  background-image:
    radial-gradient(circle at 15% 10%, color-mix(in srgb, var(--cn-primary) 18%, transparent), transparent 42%),
    radial-gradient(circle at 85% 20%, color-mix(in srgb, var(--cn-accent) 16%, transparent), transparent 40%);
  color: var(--cn-text);
  line-height: 1.6;
}
a { color: inherit; text-decoration: none; }
img { max-width: 100%; display: block; }
.cn-container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }
.cn-pad-sm { padding: 28px 0; }
.cn-pad-md { padding: 56px 0; }
.cn-pad-lg { padding: 84px 0; }
.cn-align-left { text-align: left; }
.cn-align-center { text-align: center; }
.cn-align-right { text-align: right; }

.cn-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 11px 22px;
  border-radius: var(--cn-radius);
  font-size: 14px;
  font-weight: 600;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 0.18s ease, filter 0.18s ease;
}
.cn-btn:hover { transform: translateY(-1px); filter: brightness(1.08); }
.cn-btn-primary {
  background: linear-gradient(135deg, var(--cn-primary), var(--cn-accent));
  color: #ffffff;
}
.cn-btn-secondary {
  background: var(--cn-surface);
  border-color: var(--cn-border);
  color: var(--cn-text);
}

.cn-navbar {
  position: sticky;
  top: 0;
  z-index: 40;
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--cn-border);
  background: color-mix(in srgb, var(--cn-bg) 80%, transparent);
}
.cn-nav-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 68px;
}
.cn-brand { font-weight: 800; font-size: 18px; letter-spacing: -0.02em; }
.cn-nav-links { display: flex; flex-wrap: wrap; align-items: center; gap: 20px; font-size: 14px; color: var(--cn-muted); }
.cn-nav-links a:hover { color: var(--cn-text); }

.cn-eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--cn-border);
  color: var(--cn-primary);
  margin-bottom: 14px;
}
.cn-h1 { font-size: clamp(32px, 5vw, 56px); font-weight: 800; line-height: 1.1; margin: 0 0 16px; letter-spacing: -0.03em; }
.cn-h2 { font-size: clamp(24px, 3.5vw, 36px); font-weight: 700; line-height: 1.2; margin: 0 0 12px; letter-spacing: -0.02em; }
.cn-sub { color: var(--cn-muted); max-width: 680px; margin: 0 auto 24px; font-size: 16px; }
.cn-align-left .cn-sub { margin-left: 0; }
.cn-actions { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
.cn-align-left .cn-actions { justify-content: flex-start; }

.cn-grid-3 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin-top: 28px; }
.cn-grid-2 { display: grid; gap: 20px; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); margin-top: 28px; }
.cn-card {
  background: var(--cn-surface);
  border: 1px solid var(--cn-border);
  border-radius: var(--cn-radius);
  padding: 24px;
  text-align: left;
}
.cn-card-featured { border-color: var(--cn-primary); box-shadow: 0 0 32px -12px var(--cn-primary); }
.cn-price { font-size: 36px; font-weight: 800; margin: 12px 0; }
.cn-gallery-img { width: 100%; height: 220px; object-fit: cover; border-radius: calc(var(--cn-radius) - 4px); margin-bottom: 12px; }
.cn-form { max-width: 520px; margin: 24px auto 0; display: grid; gap: 12px; text-align: left; }
.cn-input {
  width: 100%;
  padding: 11px 14px;
  border-radius: calc(var(--cn-radius) - 4px);
  border: 1px solid var(--cn-border);
  background: var(--cn-bg);
  color: var(--cn-text);
  font: inherit;
}
.cn-footer { border-top: 1px solid var(--cn-border); padding: 32px 0; color: var(--cn-muted); font-size: 13px; }
.cn-footer-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }

@keyframes cnFadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cnZoomIn { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
.cn-anim-fade-up { animation: cnFadeUp 0.5s ease both; }
.cn-anim-zoom-in { animation: cnZoomIn 0.45s ease both; }

@media (prefers-reduced-motion: reduce) {
  .cn-anim-fade-up, .cn-anim-zoom-in { animation: none; }
}
`;
}

function renderBlockHtml(block: BuilderBlock): string {
  const padClass = `cn-pad-${block.style.paddingY}`;
  const alignClass = `cn-align-${block.style.textAlign}`;
  const animClass =
    block.style.animation === 'fade-up'
      ? 'cn-anim-fade-up'
      : block.style.animation === 'zoom-in'
        ? 'cn-anim-zoom-in'
        : '';

  const inlineStyles: string[] = [];
  if (block.style.backgroundColor) {
    inlineStyles.push(`background:${sanitizeColor(block.style.backgroundColor, 'transparent')}`);
  }
  if (block.style.textColor) {
    inlineStyles.push(`color:${sanitizeColor(block.style.textColor, 'inherit')}`);
  }
  const styleAttr = inlineStyles.length > 0 ? ` style="${inlineStyles.join(';')}"` : '';

  const p = block.props;

  switch (block.type) {
    case 'navbar': {
      const links = asArray<{ label?: string; href?: string }>(p.links);
      return `<header class="cn-navbar"${styleAttr}>
  <div class="cn-container cn-nav-inner">
    <a class="cn-brand" href="index.html">${escapeHtml(asString(p.brand, 'CloudNest Site'))}</a>
    <nav class="cn-nav-links">
      ${links.map((l) => `<a href="${escapeHtml(sanitizeHref(l.href))}">${escapeHtml(asString(l.label, 'Link'))}</a>`).join('\n      ')}
      ${asString(p.ctaLabel) ? `<a class="cn-btn cn-btn-primary" href="${escapeHtml(sanitizeHref(p.ctaHref))}">${escapeHtml(asString(p.ctaLabel))}</a>` : ''}
    </nav>
  </div>
</header>`;
    }

    case 'hero': {
      const img = sanitizeHref(p.imageUrl, '');
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
    <h1 class="cn-h1">${escapeHtml(asString(p.headline, 'Hero Headline'))}</h1>
    <p class="cn-sub">${escapeHtml(asString(p.subtext))}</p>
    <div class="cn-actions">
      ${asString(p.primaryLabel) ? `<a class="cn-btn cn-btn-primary" href="${escapeHtml(sanitizeHref(p.primaryHref))}">${escapeHtml(asString(p.primaryLabel))}</a>` : ''}
      ${asString(p.secondaryLabel) ? `<a class="cn-btn cn-btn-secondary" href="${escapeHtml(sanitizeHref(p.secondaryHref))}">${escapeHtml(asString(p.secondaryLabel))}</a>` : ''}
    </div>
    ${img ? `<div style="margin-top:32px"><img src="${escapeHtml(img)}" alt="Hero visual" style="margin:0 auto;border-radius:var(--cn-radius);max-height:420px;object-fit:cover;" /></div>` : ''}
  </div>
</section>`;
    }

    case 'features': {
      const items = asArray<{ title?: string; description?: string }>(p.items);
      return `<section id="features" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Features'))}</h2>
    <p class="cn-sub">${escapeHtml(asString(p.subheading))}</p>
    <div class="cn-grid-3">
      ${items
        .map(
          (item) => `<article class="cn-card">
        <h3 style="margin:0 0 8px;font-size:18px;">${escapeHtml(asString(item.title, 'Feature'))}</h3>
        <p style="margin:0;color:var(--cn-muted);font-size:14px;">${escapeHtml(asString(item.description))}</p>
      </article>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'pricing': {
      const tiers = asArray<{
        name?: string;
        price?: string;
        description?: string;
        ctaLabel?: string;
        featured?: boolean;
      }>(p.tiers);
      return `<section id="pricing" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Pricing'))}</h2>
    <p class="cn-sub">${escapeHtml(asString(p.subheading))}</p>
    <div class="cn-grid-3">
      ${tiers
        .map(
          (tier) => `<article class="cn-card ${tier.featured ? 'cn-card-featured' : ''}">
        <h3 style="margin:0;font-size:18px;">${escapeHtml(asString(tier.name, 'Plan'))}</h3>
        <p class="cn-price">${escapeHtml(asString(tier.price, '$0'))}</p>
        <p style="margin:0 0 18px;color:var(--cn-muted);font-size:14px;">${escapeHtml(asString(tier.description))}</p>
        <a class="cn-btn ${tier.featured ? 'cn-btn-primary' : 'cn-btn-secondary'}" style="width:100%;" href="#contact">${escapeHtml(asString(tier.ctaLabel, 'Choose Plan'))}</a>
      </article>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'gallery': {
      const items = asArray<{ caption?: string; imageUrl?: string }>(p.items);
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Gallery'))}</h2>
    <div class="cn-grid-3">
      ${items
        .map((item) => {
          const src = sanitizeHref(item.imageUrl, '');
          return `<figure class="cn-card" style="margin:0;">
        ${src ? `<img class="cn-gallery-img" src="${escapeHtml(src)}" alt="${escapeHtml(asString(item.caption, 'Gallery item'))}" />` : ''}
        <figcaption style="font-size:14px;font-weight:500;">${escapeHtml(asString(item.caption))}</figcaption>
      </figure>`;
        })
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'testimonials': {
      const items = asArray<{ quote?: string; author?: string; role?: string }>(p.items);
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Testimonials'))}</h2>
    <div class="cn-grid-2">
      ${items
        .map(
          (item) => `<blockquote class="cn-card" style="margin:0;">
        <p style="margin:0 0 14px;font-size:15px;">&ldquo;${escapeHtml(asString(item.quote))}&rdquo;</p>
        <footer style="font-size:13px;color:var(--cn-muted);"><strong style="color:var(--cn-text);">${escapeHtml(asString(item.author))}</strong> &bull; ${escapeHtml(asString(item.role))}</footer>
      </blockquote>`,
        )
        .join('\n      ')}
    </div>
  </div>
</section>`;
    }

    case 'contact': {
      return `<section id="contact" class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <div class="cn-card" style="max-width:640px;margin:0 auto;">
      <h2 class="cn-h2" style="text-align:center;">${escapeHtml(asString(p.heading, 'Contact Us'))}</h2>
      <p class="cn-sub" style="text-align:center;">${escapeHtml(asString(p.subtext))}</p>
      <form class="cn-form" action="mailto:${escapeHtml(asString(p.recipientEmail, 'hello@example.com'))}" method="post" enctype="text/plain">
        <input class="cn-input" type="text" name="name" placeholder="Your name" required />
        <input class="cn-input" type="email" name="email" placeholder="you@example.com" required />
        <textarea class="cn-input" name="message" rows="4" placeholder="How can we help?" required></textarea>
        <button class="cn-btn cn-btn-primary" type="submit">${escapeHtml(asString(p.buttonLabel, 'Send Message'))}</button>
      </form>
    </div>
  </div>
</section>`;
    }

    case 'footer': {
      const links = asArray<{ label?: string; href?: string }>(p.links);
      return `<footer class="cn-footer"${styleAttr}>
  <div class="cn-container cn-footer-inner">
    <span>${escapeHtml(asString(p.copyright, 'Built with CloudNest'))}</span>
    <div style="display:flex;gap:16px;">
      ${links.map((l) => `<a href="${escapeHtml(sanitizeHref(l.href))}">${escapeHtml(asString(l.label, 'Link'))}</a>`).join('\n      ')}
    </div>
  </div>
</footer>`;
    }

    case 'text':
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    ${asString(p.heading) ? `<h2 class="cn-h2">${escapeHtml(asString(p.heading))}</h2>` : ''}
    <p style="color:var(--cn-muted);margin:0;">${escapeHtml(asString(p.body))}</p>
  </div>
</section>`;

    case 'image': {
      const src = sanitizeHref(p.imageUrl, '');
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <figure style="margin:0;">
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(asString(p.alt, 'Image'))}" style="margin:0 auto;border-radius:var(--cn-radius);max-height:480px;object-fit:cover;" />` : ''}
      ${asString(p.caption) ? `<figcaption style="margin-top:10px;font-size:13px;color:var(--cn-muted);">${escapeHtml(asString(p.caption))}</figcaption>` : ''}
    </figure>
  </div>
</section>`;
    }

    case 'button':
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <a class="cn-btn ${asString(p.variant) === 'secondary' ? 'cn-btn-secondary' : 'cn-btn-primary'}" href="${escapeHtml(sanitizeHref(p.href))}">${escapeHtml(asString(p.label, 'Click here'))}</a>
  </div>
</section>`;

    case 'section':
    default:
      return `<section class="${padClass} ${alignClass} ${animClass}"${styleAttr}>
  <div class="cn-container">
    <div class="cn-card">
      ${asString(p.eyebrow) ? `<span class="cn-eyebrow">${escapeHtml(asString(p.eyebrow))}</span>` : ''}
      <h2 class="cn-h2">${escapeHtml(asString(p.heading, 'Section'))}</h2>
      <p style="margin:0;color:var(--cn-muted);">${escapeHtml(asString(p.body))}</p>
    </div>
  </div>
</section>`;
  }
}

function renderPageHtml(page: BuilderPage, doc: BuilderDocument): string {
  const title = page.seo.title.trim() || page.name;
  const description = page.seo.description.trim();
  const ogImage = sanitizeHref(page.seo.ogImageUrl, '');

  const relativePrefix = page.path.split('/').filter(Boolean).length > 1 ? '../' : '';
  const bodyContent = page.blocks.map((block) => renderBlockHtml(block)).join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    ${description ? `<meta name="description" content="${escapeHtml(description)}" />` : ''}
    <meta property="og:title" content="${escapeHtml(title)}" />
    ${description ? `<meta property="og:description" content="${escapeHtml(description)}" />` : ''}
    ${ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : ''}
    <link rel="stylesheet" href="${relativePrefix}styles.css" />
  </head>
  <body data-theme="${doc.theme.mode}">
    <main>
${bodyContent}
    </main>
  </body>
</html>
`;
}

/** Compiles a multi-page BuilderDocument into clean, semantic static HTML and CSS files. */
export function compileBuilderToFiles(doc: BuilderDocument): CompiledBuilderFile[] {
  const files: CompiledBuilderFile[] = [
    {
      relativePath: 'styles.css',
      content: buildStylesheet(doc.theme),
    },
  ];

  for (const page of doc.pages) {
    files.push({
      relativePath: pagePathToFilePath(page.path),
      content: renderPageHtml(page, doc),
    });
  }

  return files;
}
