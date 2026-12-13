import { describe, expect, it, vi } from 'vitest';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { MAX_FIRESTORE_BLOB_BYTES } from '@/lib/firebase/blob-store';
import { WEBSITE_CATEGORIES, websiteBlueprintSchema } from './website-blueprint';
import {
  buildRichSaffronEmberBuilderState,
  generateWebsiteBuilderWithAi,
  inferSiteDomain,
  regenerateBuilderSectionWithAi,
} from './site-generator';

describe('domain-adaptive AI website generator', () => {
  it('generates a complete 13-section restaurant website with categorized menu, chef intro, specials, hours, sample placeholders, and reservation form', async () => {
    const res = await generateWebsiteBuilderWithAi({
      projectName: 'Saffron & Ember',
      prompt: 'Wood-fired seasonal kitchen and neighborhood cocktail dining room',
    });

    expect(res.spec.domain).toBe('restaurant');
    expect(res.spec.formMode).toBe('reservation');

    const blocks = res.builderDocument.pages[0]!.blocks;
    expect(blocks.map((b) => b.type)).toEqual([
      'navbar',
      'hero',
      'app_portal',
      'section',
      'section',
      'features',
      'section',
      'gallery',
      'section',
      'testimonials',
      'section',
      'section',
      'contact',
      'footer',
    ]);

    const files = compileBuilderToFiles(res.builderDocument);
    const html = files.find((f) => f.relativePath === 'index.html')!.content;
    const css = files.find((f) => f.relativePath === 'styles.css')!.content;

    // Verify all requested restaurant sections and interactive controls are rendered
    expect(html).toContain('id="about"');
    expect(html).toContain('id="leader"');
    expect(html).toContain('id="features"');
    expect(html).toContain('data-cn-filter-bar="1"');
    expect(html).toContain('data-cn-filter-value="Starters"');
    expect(html).toContain('data-cn-filter-value="Mains"');
    expect(html).toContain('data-cn-filter-value="Desserts"');
    expect(html).toContain('data-cn-filter-value="Drinks"');
    expect(html).toContain('id="specials"');
    expect(html).toContain('id="gallery"');
    expect(html).toContain('data-cn-lightbox="1"');
    expect(html).toContain('id="experience"');
    expect(html).toContain('id="testimonials"');
    expect(html).toContain('Sample Placeholder');
    expect(html).toContain('id="hours"');
    expect(html).toContain('id="location"');
    expect(html).toContain('(555) 010-2400');
    expect(html).toContain('data-cn-form-type="reservation"');
    expect(html).toContain('class="cn-footer-cols"');
    expect(html).toContain('class="cn-nav-toggle"');

    // Fits comfortably inside free Firestore blob limits
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThan(MAX_FIRESTORE_BLOB_BYTES);
    expect(Buffer.byteLength(css, 'utf8')).toBeLessThan(MAX_FIRESTORE_BLOB_BYTES);
  });

  it('adapts generically for portfolios, SaaS platforms, and healthcare/wellness studios', async () => {
    expect(inferSiteDomain('Northwind Analytics', 'B2B SaaS metrics dashboard')).toBe('saas');
    expect(inferSiteDomain('Elena Vance', 'Frontend engineer developer portfolio')).toBe(
      'portfolio',
    );
    expect(inferSiteDomain('Solstice Yoga Studio', 'Mindful yoga and massage therapy')).toBe(
      'healthcare',
    );

    const portfolioRes = await generateWebsiteBuilderWithAi({
      projectName: 'Elena Vance Studio',
      prompt: 'Full-stack product engineer portfolio with systems case studies',
    });
    expect(portfolioRes.spec.domain).toBe('portfolio');
    expect(portfolioRes.spec.formMode).toBe('contact');

    const portfolioHtml = compileBuilderToFiles(portfolioRes.builderDocument).find(
      (f) => f.relativePath === 'index.html',
    )!.content;
    expect(portfolioHtml).toContain('data-cn-filter-bar="1"');
    expect(portfolioHtml).toContain('data-cn-form-type="contact"');
    expect(portfolioHtml).not.toContain('type="date" name="reservationDate"');

    const wellnessRes = await generateWebsiteBuilderWithAi({
      projectName: 'Solstice Wellness & Spa',
      prompt: 'Holistic massage therapy and restorative sessions',
    });
    expect(wellnessRes.spec.domain).toBe('healthcare');
    expect(wellnessRes.spec.formMode).toBe('reservation');
  });

  it('falls back cleanly to complete deterministic generation if Gemini fails or returns malformed output', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('upstream error', { status: 503 }));

    const result = await generateWebsiteBuilderWithAi({
      projectName: 'Harvest Bakery & Cafe',
      prompt: 'Artisan sourdough bakery and morning espresso bar',
      apiKey: 'AIzaTestFakeKey1234567890',
      model: 'gemini-2.5-flash-lite',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.source).toBe('fallback');
    expect(result.spec.domain).toBe('restaurant');
    expect(result.builderDocument.pages[0]!.blocks.length).toBeGreaterThanOrEqual(12);

    fetchSpy.mockRestore();
  });

  it('keeps the built-in Saffron & Ember template builderState synced with all rich sections', () => {
    const saffronDoc = buildRichSaffronEmberBuilderState();
    const html = compileBuilderToFiles(saffronDoc).find(
      (f) => f.relativePath === 'index.html',
    )!.content;
    expect(html).toContain('Saffron &amp; Ember');
    expect(html).toContain('Categorized Seasonal Menu');
    expect(html).toContain('Request a Reservation');
  });

  it('supports all 12 website categories, validated WebsiteBlueprints, multi-page builds, demo ecommerce bag, and single-section regeneration', async () => {
    for (const cat of WEBSITE_CATEGORIES) {
      const res = await generateWebsiteBuilderWithAi({
        projectName: `CloudNest ${cat} Test`,
        prompt: `Generate a complete ${cat} website`,
        options: {
          category: cat,
          requiredPages: ['About', 'Contact'],
          requiredFunctionality: ['Responsive layout', 'Validated lead form'],
          designPreference: 'Crisp editorial layout',
          preferredMode: cat === 'education' ? 'light' : 'dark',
          preferredPrimaryColor: '#E5142B',
          additionalInstructions: '',
        },
      });

      expect(res.spec.domain).toBe(cat);
      expect(websiteBlueprintSchema.safeParse(res.blueprint).success).toBe(true);
      expect(res.blueprint.pages.length).toBeGreaterThanOrEqual(3);
      expect(res.builderDocument.pages.length).toBeGreaterThanOrEqual(3);
      expect(res.builderDocument.theme.primaryColor).toBe('#E5142B');
    }

    const shopRes = await generateWebsiteBuilderWithAi({
      projectName: 'Northside Goods Store',
      prompt: 'Online boutique storefront for desk essentials and bags',
      options: {
        category: 'ecommerce',
        requiredPages: ['Catalog'],
        requiredFunctionality: [],
        designPreference: '',
        preferredMode: 'auto',
        additionalInstructions: '',
      },
    });
    const shopFiles = compileBuilderToFiles(shopRes.builderDocument);
    const shopHtml = shopFiles.find((f) => f.relativePath === 'index.html')!.content;
    expect(shopHtml).toContain('data-cn-cart-tray="1"');
    expect(shopHtml).toContain('data-cn-add-cart="1"');
    expect(shopHtml).toContain('Demo Storefront');
    expect(shopFiles.some((f) => f.relativePath === 'catalog.html')).toBe(true);

    const regen = await regenerateBuilderSectionWithAi({
      projectName: 'Northside Goods Store',
      sectionId: 'blk_hero',
      instructions: 'Minimalist flagship launch headline',
      currentDocument: shopRes.builderDocument,
    });
    expect(regen.block.id).toBe('blk_hero');
    expect(regen.block.type).toBe('hero');
  });
});
