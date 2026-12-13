import { describe, expect, it } from 'vitest';
import { createInitialBuilderDocument } from '@/lib/builder/defaults';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import {
  computeLiveSiteBaseHref,
  getDirectoryPrefixFromPathname,
  injectLiveHtmlBaseHref,
  injectLiveSiteMeta,
} from '@/lib/deploy/live-html';
import { minifyCss } from '@/lib/deploy/optimize';

describe('live-html relative asset resolution & CSS minification', () => {
  it('computes expected <base href> for root, nested index, and nested file paths', () => {
    expect(
      computeLiveSiteBaseHref({ slug: 'saffron-ember-bistro', resolvedPath: 'index.html' }),
    ).toBe('/s/saffron-ember-bistro/');

    expect(
      computeLiveSiteBaseHref({
        slug: 'saffron-ember-bistro',
        resolvedPath: 'menu/specials/index.html',
      }),
    ).toBe('/s/saffron-ember-bistro/menu/specials/');

    expect(
      computeLiveSiteBaseHref({
        slug: 'saffron-ember-bistro',
        resolvedPath: 'menu/dinner.html',
      }),
    ).toBe('/s/saffron-ember-bistro/menu/');

    expect(
      computeLiveSiteBaseHref({
        slug: 'saffron-ember-bistro',
        resolvedPath: 'menu/index.html',
        mountRoot: '/',
      }),
    ).toBe('/menu/');
  });

  it('injects <base> only when browser directory does not already match asset directory', () => {
    const html =
      '<!doctype html><html><head><link rel="stylesheet" href="styles.css" /></head><body></body></html>';

    // Without trailing slash on /s/saffron-ember-bistro, directory is /s/ != /s/saffron-ember-bistro/
    expect(getDirectoryPrefixFromPathname('/s/saffron-ember-bistro')).toBe('/s/');
    const injected = injectLiveHtmlBaseHref(
      html,
      '/s/saffron-ember-bistro/',
      '/s/saffron-ember-bistro',
    );
    expect(injected).toContain('<head><base href="/s/saffron-ember-bistro/" /><link');

    // With trailing slash on /s/saffron-ember-bistro/, directory matches so no extra <base> is needed
    const unchanged = injectLiveHtmlBaseHref(
      html,
      '/s/saffron-ember-bistro/',
      '/s/saffron-ember-bistro/',
    );
    expect(unchanged).not.toContain('<base ');

    // Subdirectory clean URL /s/demo/blog serving blog/index.html needs /s/demo/blog/
    const subInjected = injectLiveHtmlBaseHref(html, '/s/demo/blog/', '/s/demo/blog');
    expect(subInjected).toContain('<base href="/s/demo/blog/" />');

    // Never duplicates an author-supplied <base> tag
    const withExistingBase = '<head><base href="/custom/" /></head>';
    expect(injectLiveHtmlBaseHref(withExistingBase, '/s/demo/', '/s/demo')).toBe(withExistingBase);
  });

  it('preserves CSS calc() operators and descendant pseudo-selectors during minification', () => {
    const css = `
      .card :hover { color: #fff; }
      .hero { min-height: calc(100vh - 68px + 4px); }
    `;
    const minified = minifyCss(css);
    expect(minified).toContain('.card :hover{color:#fff}');
    expect(minified).toContain('calc(100vh - 68px + 4px)');
  });

  it('generates valid relative parent prefixes for deeply nested builder pages', () => {
    const doc = createInitialBuilderDocument('Deep Bistro');
    doc.pages.push({
      id: 'page_nested',
      name: 'Seasonal Tasting',
      path: '/menu/seasonal/tasting',
      seo: { title: 'Tasting', description: '', ogImageUrl: '' },
      blocks: [doc.pages[0]!.blocks[0]!],
    });

    const files = compileBuilderToFiles(doc);
    const nested = files.find((f) => f.relativePath === 'menu/seasonal/tasting.html');
    expect(nested?.content).toContain('<link rel="stylesheet" href="../../styles.css" />');
    expect(nested?.content).toContain('href="../../index.html"');

    const indexHtml = files.find((f) => f.relativePath === 'index.html')!.content;
    const withMeta = injectLiveSiteMeta(indexHtml, {
      slug: 'deep-bistro',
      formEndpoint: '/api/forms/submit',
      formToken: 'deep-bistro.12345.sig',
    });
    expect(withMeta).toContain('<meta name="cloudnest-site-slug" content="deep-bistro" />');
    expect(withMeta).toContain(
      '<meta name="cloudnest-form-endpoint" content="/api/forms/submit" />',
    );
    expect(withMeta).toContain(
      '<meta name="cloudnest-form-token" content="deep-bistro.12345.sig" />',
    );
  });
});
