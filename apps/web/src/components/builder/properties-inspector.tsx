'use client';

import { Palette, Plus, SearchCheck, Sliders, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DEFAULT_TECHNICAL_SKILLS,
  normalizeFeatureItems,
  SKILL_ICON_OPTIONS,
  type FeatureSkillItem,
  type SkillIconKey,
} from '@/lib/builder/skills';
import type { BuilderBlock, BuilderBlockStyle, BuilderTheme } from '@/lib/builder/types';
import { useBuilderStore } from '@/store/use-builder-store';

const QUICK_IMAGE_PRESETS = [
  {
    label: 'Modern Workspace',
    url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Studio Portrait',
    url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1000&q=80',
  },
  {
    label: 'Code & Tech',
    url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=80',
  },
  {
    label: 'Editorial Abstract',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
  },
] as const;

function asStr(val: unknown): string {
  return typeof val === 'string' ? val : '';
}

interface PropertiesInspectorProps {
  onRegenerateSection?: (block: BuilderBlock) => void;
}

export function PropertiesInspector({ onRegenerateSection }: PropertiesInspectorProps) {
  const doc = useBuilderStore((s) => s.document);
  const activePageId = useBuilderStore((s) => s.activePageId);
  const selectedBlockId = useBuilderStore((s) => s.selectedBlockId);
  const updateBlockProps = useBuilderStore((s) => s.updateBlockProps);
  const updateBlockStyle = useBuilderStore((s) => s.updateBlockStyle);
  const updatePageSeo = useBuilderStore((s) => s.updatePageSeo);
  const updateTheme = useBuilderStore((s) => s.updateTheme);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0]!;
  const selectedBlock = activePage.blocks.find((b) => b.id === selectedBlockId) ?? null;

  return (
    <aside
      aria-label="Properties inspector"
      className="glass-card flex h-full flex-col overflow-hidden rounded-2xl"
    >
      <Tabs defaultValue="block" className="flex h-full flex-col">
        <div className="border-b border-border/60 p-2.5">
          <TabsList className="grid h-9 w-full grid-cols-3 p-0.5">
            <TabsTrigger value="block" className="gap-1 rounded-xl px-2 py-1 text-xs">
              <Sliders className="h-3 w-3" aria-hidden="true" />
              Block
            </TabsTrigger>
            <TabsTrigger value="seo" className="gap-1 rounded-xl px-2 py-1 text-xs">
              <SearchCheck className="h-3 w-3" aria-hidden="true" />
              SEO
            </TabsTrigger>
            <TabsTrigger value="theme" className="gap-1 rounded-xl px-2 py-1 text-xs">
              <Palette className="h-3 w-3" aria-hidden="true" />
              Theme
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Block Properties */}
        <TabsContent value="block" className="mt-0 flex-1 space-y-5 overflow-y-auto p-4">
          {!selectedBlock ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Select a block on the canvas to inspect its content, spacing, colors, and animations.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                <div className="min-w-0">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#E5142B]">
                    {selectedBlock.type}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {selectedBlock.id}
                  </span>
                </div>
                {onRegenerateSection ? (
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-[11px]"
                    onClick={() => onRegenerateSection(selectedBlock)}
                  >
                    <Sparkles className="h-3 w-3 text-[#E5142B]" aria-hidden="true" />
                    AI Rewrite
                  </Button>
                ) : null}
              </div>

              {/* Content Fields */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Content &amp; Links
                </p>

                {typeof selectedBlock.props.brand === 'string' ||
                typeof selectedBlock.props.brandName === 'string' ? (
                  <Input
                    label="Brand Name"
                    value={
                      typeof selectedBlock.props.brand === 'string'
                        ? selectedBlock.props.brand
                        : asStr(selectedBlock.props.brandName)
                    }
                    onChange={(e) => updateBlockProps(selectedBlock.id, { brand: e.target.value })}
                  />
                ) : null}

                {typeof selectedBlock.props.eyebrow === 'string' ? (
                  <Input
                    label="Eyebrow"
                    value={asStr(selectedBlock.props.eyebrow)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { eyebrow: e.target.value })
                    }
                  />
                ) : null}

                {typeof selectedBlock.props.headline === 'string' ? (
                  <Input
                    label="Headline"
                    value={asStr(selectedBlock.props.headline)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { headline: e.target.value })
                    }
                  />
                ) : null}

                {typeof selectedBlock.props.heading === 'string' ? (
                  <Input
                    label={selectedBlock.type === 'features' ? 'Section Title' : 'Heading'}
                    value={asStr(selectedBlock.props.heading)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { heading: e.target.value })
                    }
                  />
                ) : null}

                {selectedBlock.type === 'features' ? (
                  <Input
                    label="Subheading (Optional)"
                    placeholder="Core languages, tools, and cloud technologies"
                    value={asStr(selectedBlock.props.subheading)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { subheading: e.target.value })
                    }
                  />
                ) : null}

                {typeof selectedBlock.props.subtext === 'string' ? (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-foreground">Subtext</label>
                    <textarea
                      rows={3}
                      value={asStr(selectedBlock.props.subtext)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { subtext: e.target.value })
                      }
                      className="w-full rounded-2xl border border-input bg-background/60 p-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                ) : null}

                {typeof selectedBlock.props.body === 'string' ? (
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-foreground">Body Text</label>
                    <textarea
                      rows={3}
                      value={asStr(selectedBlock.props.body)}
                      onChange={(e) => updateBlockProps(selectedBlock.id, { body: e.target.value })}
                      className="w-full rounded-2xl border border-input bg-background/60 p-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                ) : null}

                {typeof selectedBlock.props.primaryLabel === 'string' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Primary CTA"
                      value={asStr(selectedBlock.props.primaryLabel)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { primaryLabel: e.target.value })
                      }
                    />
                    <Input
                      label="Primary Link"
                      value={asStr(selectedBlock.props.primaryHref)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { primaryHref: e.target.value })
                      }
                    />
                  </div>
                ) : null}

                {typeof selectedBlock.props.ctaLabel === 'string' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="CTA Label"
                      value={asStr(selectedBlock.props.ctaLabel)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { ctaLabel: e.target.value })
                      }
                    />
                    <Input
                      label="CTA Href"
                      value={asStr(selectedBlock.props.ctaHref)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { ctaHref: e.target.value })
                      }
                    />
                  </div>
                ) : null}

                {typeof selectedBlock.props.label === 'string' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Button Label"
                      value={asStr(selectedBlock.props.label)}
                      onChange={(e) =>
                        updateBlockProps(selectedBlock.id, { label: e.target.value })
                      }
                    />
                    <Input
                      label="Button Link"
                      value={asStr(selectedBlock.props.href)}
                      onChange={(e) => updateBlockProps(selectedBlock.id, { href: e.target.value })}
                    />
                  </div>
                ) : null}

                {typeof selectedBlock.props.imageUrl === 'string' ||
                typeof selectedBlock.props.src === 'string' ? (
                  <div className="space-y-1.5">
                    <Input
                      label="Image URL"
                      placeholder="https://... or assets/hero.png"
                      value={
                        typeof selectedBlock.props.imageUrl === 'string'
                          ? asStr(selectedBlock.props.imageUrl)
                          : asStr(selectedBlock.props.src)
                      }
                      onChange={(e) =>
                        updateBlockProps(
                          selectedBlock.id,
                          typeof selectedBlock.props.imageUrl === 'string'
                            ? { imageUrl: e.target.value }
                            : { src: e.target.value },
                        )
                      }
                    />
                    <div className="flex flex-wrap gap-1">
                      {QUICK_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateBlockProps(
                              selectedBlock.id,
                              typeof selectedBlock.props.imageUrl === 'string'
                                ? { imageUrl: preset.url }
                                : { src: preset.url },
                            )
                          }
                          className="rounded-lg border border-border/70 bg-background/50 px-2 py-0.5 text-[10px] text-muted-foreground transition hover:border-[#E5142B] hover:text-foreground"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {typeof selectedBlock.props.recipientEmail === 'string' ? (
                  <Input
                    label="Form Email"
                    value={asStr(selectedBlock.props.recipientEmail)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { recipientEmail: e.target.value })
                    }
                  />
                ) : null}

                {typeof selectedBlock.props.copyright === 'string' ? (
                  <Input
                    label="Copyright Text"
                    value={asStr(selectedBlock.props.copyright)}
                    onChange={(e) =>
                      updateBlockProps(selectedBlock.id, { copyright: e.target.value })
                    }
                  />
                ) : null}

                {selectedBlock.type === 'features'
                  ? (() => {
                      const items = normalizeFeatureItems(selectedBlock.props.items);
                      const commitItems = (nextItems: FeatureSkillItem[]) =>
                        updateBlockProps(selectedBlock.id, { items: nextItems });
                      return (
                        <div className="space-y-2.5 border-t border-border/60 pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Skill Cards ({items.length})
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlockProps(selectedBlock.id, {
                                    heading: 'Technical Skills',
                                    items: DEFAULT_TECHNICAL_SKILLS.map((s) => ({ ...s })),
                                  })
                                }
                                title="Load Technical Skills (Python, Java, C, HTML, CSS, JavaScript, Linux, Power BI, Cloud Computing)"
                                className="inline-flex items-center gap-1 rounded-[8px] border border-[#2A2A30] bg-[#08080A] px-2 py-1 text-[11px] font-medium text-white transition-colors hover:border-[#E5142B]"
                              >
                                <Sparkles className="h-3 w-3 text-[#E5142B]" aria-hidden="true" />
                                Preset
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  commitItems([
                                    ...items,
                                    { title: 'New Skill', description: '', icon: 'code' },
                                  ])
                                }
                                className="inline-flex items-center gap-1 rounded-[8px] bg-[#E5142B] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#C20F23]"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" />
                                Add Skill
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {items.map((item, idx) => (
                              <div
                                key={idx}
                                className="space-y-2 rounded-[10px] border border-[#2A2A30] bg-[#08080A] p-2.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#E5142B]">
                                    Skill #{idx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      commitItems(items.filter((_, itemIdx) => itemIdx !== idx))
                                    }
                                    aria-label={`Delete ${item.title || `skill ${idx + 1}`}`}
                                    className="rounded p-1 text-[#888888] transition-colors hover:bg-[#E5142B]/15 hover:text-[#E5142B]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <Input
                                  label="Skill Name"
                                  value={item.title}
                                  onChange={(e) => {
                                    const updated = items.map((entry, itemIdx) =>
                                      itemIdx === idx ? { ...entry, title: e.target.value } : entry,
                                    );
                                    commitItems(updated);
                                  }}
                                />

                                <div className="space-y-1">
                                  <label
                                    htmlFor={`skill-icon-${idx}`}
                                    className="block text-xs font-medium"
                                  >
                                    Icon (Optional)
                                  </label>
                                  <select
                                    id={`skill-icon-${idx}`}
                                    value={item.icon}
                                    onChange={(e) => {
                                      const nextIcon = e.target.value as SkillIconKey;
                                      const updated = items.map((entry, itemIdx) =>
                                        itemIdx === idx ? { ...entry, icon: nextIcon } : entry,
                                      );
                                      commitItems(updated);
                                    }}
                                    className="h-9 w-full rounded-[10px] border border-[#2A2A30] bg-[#101014] px-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
                                  >
                                    {SKILL_ICON_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <Input
                                  label="Note (Optional)"
                                  placeholder="Optional subtitle or stack note"
                                  value={item.description}
                                  onChange={(e) => {
                                    const updated = items.map((entry, itemIdx) =>
                                      itemIdx === idx
                                        ? { ...entry, description: e.target.value }
                                        : entry,
                                    );
                                    commitItems(updated);
                                  }}
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()
                  : null}
              </div>

              {/* Style, Spacing & Animation Controls */}
              <div className="space-y-3 border-t border-border/60 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Spacing, Colors &amp; Motion
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium">Background</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label="Block background color"
                        value={selectedBlock.style.backgroundColor || doc.theme.backgroundColor}
                        onChange={(e) =>
                          updateBlockStyle(selectedBlock.id, { backgroundColor: e.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded-lg border border-border bg-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => updateBlockStyle(selectedBlock.id, { backgroundColor: '' })}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium">Text Color</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label="Block text color"
                        value={selectedBlock.style.textColor || doc.theme.textColor}
                        onChange={(e) =>
                          updateBlockStyle(selectedBlock.id, { textColor: e.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded-lg border border-border bg-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => updateBlockStyle(selectedBlock.id, { textColor: '' })}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="block-padding" className="block text-xs font-medium">
                      Spacing
                    </label>
                    <select
                      id="block-padding"
                      value={selectedBlock.style.paddingY}
                      onChange={(e) =>
                        updateBlockStyle(selectedBlock.id, {
                          paddingY: e.target.value as BuilderBlockStyle['paddingY'],
                        })
                      }
                      className="h-9 w-full rounded-xl border border-input bg-background/60 px-2.5 text-xs"
                    >
                      <option value="sm">Compact</option>
                      <option value="md">Balanced</option>
                      <option value="lg">Spacious</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="block-align" className="block text-xs font-medium">
                      Alignment
                    </label>
                    <select
                      id="block-align"
                      value={selectedBlock.style.textAlign}
                      onChange={(e) =>
                        updateBlockStyle(selectedBlock.id, {
                          textAlign: e.target.value as BuilderBlockStyle['textAlign'],
                        })
                      }
                      className="h-9 w-full rounded-xl border border-input bg-background/60 px-2.5 text-xs"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="block-anim" className="block text-xs font-medium">
                    Entrance Animation
                  </label>
                  <select
                    id="block-anim"
                    value={selectedBlock.style.animation}
                    onChange={(e) =>
                      updateBlockStyle(selectedBlock.id, {
                        animation: e.target.value as BuilderBlockStyle['animation'],
                      })
                    }
                    className="h-9 w-full rounded-xl border border-input bg-background/60 px-2.5 text-xs"
                  >
                    <option value="none">None</option>
                    <option value="fade-up">Fade Up</option>
                    <option value="zoom-in">Zoom In</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* Per-Page SEO */}
        <TabsContent value="seo" className="mt-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div>
            <p className="text-xs font-semibold text-foreground">
              SEO for &ldquo;{activePage.name}&rdquo; (<code>{activePage.path}</code>)
            </p>
            <p className="text-[11px] text-muted-foreground">
              Embedded directly in exported HTML meta &amp; Open Graph tags.
            </p>
          </div>

          <Input
            label="Meta Title"
            value={activePage.seo.title}
            onChange={(e) => updatePageSeo(activePage.id, { title: e.target.value })}
          />

          <div className="space-y-1">
            <label className="block text-xs font-medium">Meta Description</label>
            <textarea
              rows={3}
              value={activePage.seo.description}
              onChange={(e) => updatePageSeo(activePage.id, { description: e.target.value })}
              className="w-full rounded-2xl border border-input bg-background/60 p-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <Input
            label="OG Image URL"
            placeholder="https://..."
            value={activePage.seo.ogImageUrl}
            onChange={(e) => updatePageSeo(activePage.id, { ogImageUrl: e.target.value })}
          />

          <div className="rounded-2xl border border-border/70 bg-background/50 p-3.5 text-xs">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Search Preview
            </p>
            <p className="mt-1 truncate font-medium text-[#E5142B]">
              {activePage.seo.title || activePage.name}
            </p>
            <p className="line-clamp-2 text-[11px] text-muted-foreground">
              {activePage.seo.description || 'Add a meta description for search engines.'}
            </p>
          </div>
        </TabsContent>

        {/* Global Theme */}
        <TabsContent value="theme" className="mt-0 flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-xs font-semibold text-foreground">Global Design Tokens</p>

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['Primary', 'primaryColor'],
                ['Accent', 'accentColor'],
                ['Background', 'backgroundColor'],
                ['Surface', 'surfaceColor'],
                ['Text', 'textColor'],
              ] as Array<[string, keyof BuilderTheme]>
            ).map(([label, key]) => (
              <div key={key} className="space-y-1">
                <label className="block text-xs font-medium">{label}</label>
                <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-background/40 px-2 py-1">
                  <input
                    type="color"
                    aria-label={`${label} color`}
                    value={String(doc.theme[key])}
                    onChange={(e) => updateTheme({ [key]: e.target.value })}
                    className="h-6 w-7 cursor-pointer rounded bg-transparent"
                  />
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {String(doc.theme[key])}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <label htmlFor="theme-font" className="block text-xs font-medium">
              Typography
            </label>
            <select
              id="theme-font"
              value={doc.theme.fontFamily}
              onChange={(e) =>
                updateTheme({ fontFamily: e.target.value as BuilderTheme['fontFamily'] })
              }
              className="h-9 w-full rounded-xl border border-input bg-background/60 px-3 text-xs"
            >
              <option value="inter">Inter</option>
              <option value="plus-jakarta">Plus Jakarta Sans</option>
              <option value="mono">Monospace</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="theme-radius" className="block text-xs font-medium">
                Corners
              </label>
              <select
                id="theme-radius"
                value={doc.theme.borderRadius}
                onChange={(e) =>
                  updateTheme({ borderRadius: e.target.value as BuilderTheme['borderRadius'] })
                }
                className="h-9 w-full rounded-xl border border-input bg-background/60 px-2.5 text-xs"
              >
                <option value="md">Rounded (10px)</option>
                <option value="xl">Soft (14px)</option>
                <option value="2xl">Pill-ish (18px)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="theme-mode" className="block text-xs font-medium">
                Mode
              </label>
              <select
                id="theme-mode"
                value={doc.theme.mode}
                onChange={(e) => updateTheme({ mode: e.target.value as BuilderTheme['mode'] })}
                className="h-9 w-full rounded-xl border border-input bg-background/60 px-2.5 text-xs"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
