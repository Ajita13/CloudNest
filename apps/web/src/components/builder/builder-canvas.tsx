'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Braces,
  Cloud,
  Code2,
  CopyPlus,
  Cpu,
  Database,
  Globe,
  GripVertical,
  Layers,
  Lock,
  Palette,
  Plus,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { normalizeFeatureItems, type SkillIconKey } from '@/lib/builder/skills';
import type { BuilderBlock, BuilderBlockType, BuilderTheme } from '@/lib/builder/types';
import { cn } from '@/lib/utils/cn';
import { useBuilderStore } from '@/store/use-builder-store';

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asArr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function InlineEditable({
  value,
  onCommit,
  className,
  multiline = false,
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  multiline?: boolean;
}) {
  const spanRef = useRef<HTMLSpanElement | null>(null);

  // Sync store changes (e.g., from PropertiesInspector, undo/redo, or load) into the contentEditable DOM node before paint.
  useLayoutEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if (el.textContent !== value) {
      el.textContent = value;
    }
  }, [value]);

  return (
    <span
      ref={spanRef}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline}
      onKeyDown={(e) => {
        if (!multiline && e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const next = e.currentTarget.textContent?.trim() ?? '';
        if (!next) {
          e.currentTarget.textContent = value;
          return;
        }
        if (next !== value) {
          onCommit(next);
        }
      }}
      className={cn(
        'cursor-text rounded px-1 -mx-1 outline-none transition-shadow focus:ring-2 focus:ring-[#E5142B]/70',
        className,
      )}
    />
  );
}

const SKILL_ICON_COMPONENTS: Record<
  Exclude<SkillIconKey, 'none'>,
  React.ComponentType<{ className?: string }>
> = {
  code: Code2,
  terminal: Terminal,
  cpu: Cpu,
  globe: Globe,
  palette: Palette,
  braces: Braces,
  'bar-chart': BarChart3,
  cloud: Cloud,
  database: Database,
  layers: Layers,
  sparkles: Sparkles,
};

function BlockCanvasPreview({
  block,
  theme,
  onCommitProp,
  onPatchProps,
}: {
  block: BuilderBlock;
  theme: BuilderTheme;
  onCommitProp: (key: string, val: string) => void;
  onPatchProps: (patch: Record<string, unknown>) => void;
}) {
  const p = block.props;
  const padClass =
    block.style.paddingY === 'sm'
      ? 'py-5 px-5'
      : block.style.paddingY === 'lg'
        ? 'py-14 px-6'
        : 'py-9 px-6';
  const alignClass =
    block.style.textAlign === 'center'
      ? 'text-center'
      : block.style.textAlign === 'right'
        ? 'text-right'
        : 'text-left';

  const blockStyle: React.CSSProperties = {
    backgroundColor: block.style.backgroundColor || undefined,
    color: block.style.textColor || undefined,
  };

  switch (block.type) {
    case 'navbar': {
      const links = asArr<{ label?: string; href?: string }>(p.links);
      const brandValue =
        typeof p.brand === 'string' ? p.brand : asStr(p.brandName, 'Aurora Studio');
      const ctaLabelValue = asStr(p.ctaLabel);
      const ctaHrefValue = asStr(p.ctaHref);
      return (
        <div
          style={blockStyle}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4"
        >
          <span className="font-display text-base font-bold">
            <InlineEditable value={brandValue} onCommit={(v) => onCommitProp('brand', v)} />
          </span>
          <div className="flex flex-wrap items-center gap-4 text-xs opacity-80">
            {links.map((l, idx) => (
              <span key={idx}>{l.label ?? 'Link'}</span>
            ))}
            {ctaLabelValue ? (
              <span
                title={ctaHrefValue ? `Link: ${ctaHrefValue}` : undefined}
                style={{
                  background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
                }}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
              >
                <InlineEditable
                  value={ctaLabelValue}
                  onCommit={(v) => onCommitProp('ctaLabel', v)}
                />
              </span>
            ) : null}
          </div>
        </div>
      );
    }

    case 'hero':
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-4')}>
          {asStr(p.eyebrow) ? (
            <span
              style={{ borderColor: theme.primaryColor, color: theme.primaryColor }}
              className="inline-block rounded-full border px-3 py-1 text-[11px] font-semibold"
            >
              <InlineEditable
                value={asStr(p.eyebrow)}
                onCommit={(v) => onCommitProp('eyebrow', v)}
              />
            </span>
          ) : null}
          <h2 className="font-display text-2xl font-extrabold leading-tight sm:text-4xl">
            <InlineEditable
              value={asStr(p.headline, 'Hero Headline')}
              onCommit={(v) => onCommitProp('headline', v)}
            />
          </h2>
          <p className="mx-auto max-w-xl text-sm opacity-75">
            <InlineEditable
              value={asStr(p.subtext)}
              multiline
              onCommit={(v) => onCommitProp('subtext', v)}
            />
          </p>
          <div
            className={cn(
              'flex flex-wrap gap-2.5 pt-2',
              block.style.textAlign === 'center' && 'justify-center',
              block.style.textAlign === 'right' && 'justify-end',
            )}
          >
            {asStr(p.primaryLabel) ? (
              <span
                style={{
                  background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
                }}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
              >
                <InlineEditable
                  value={asStr(p.primaryLabel)}
                  onCommit={(v) => onCommitProp('primaryLabel', v)}
                />
              </span>
            ) : null}
            {asStr(p.secondaryLabel) ? (
              <span className="rounded-xl border border-current/20 px-4 py-2 text-xs font-semibold">
                <InlineEditable
                  value={asStr(p.secondaryLabel)}
                  onCommit={(v) => onCommitProp('secondaryLabel', v)}
                />
              </span>
            ) : null}
          </div>
        </div>
      );

    case 'features': {
      const items = normalizeFeatureItems(p.items);
      const isLight = theme.mode === 'light';
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-5')}>
          <div>
            <h3 className="font-display text-xl font-bold">
              <InlineEditable
                value={asStr(p.heading, 'Technical Skills')}
                onCommit={(v) => onCommitProp('heading', v)}
              />
            </h3>
            {asStr(p.subheading) ? (
              <p className="mt-1 text-xs opacity-70">
                <InlineEditable
                  value={asStr(p.subheading)}
                  onCommit={(v) => onCommitProp('subheading', v)}
                />
              </p>
            ) : null}
          </div>
          {items.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#2A2A30] bg-[#101014]/60 p-6 text-center text-xs text-[#888888]">
              No skill cards yet. Click &ldquo;+ Add Skill&rdquo; in the right-side Properties
              panel.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, i) => {
                const IconComp = item.icon !== 'none' ? SKILL_ICON_COMPONENTS[item.icon] : null;
                return (
                  <div
                    key={i}
                    style={{
                      backgroundColor: isLight ? '#FFFFFF' : theme.surfaceColor || '#101014',
                      borderColor: isLight ? '#EEEEEE' : '#2A2A30',
                    }}
                    className="rounded-[14px] border p-4 text-left transition-colors hover:border-[#E5142B]"
                  >
                    <div className="flex items-center gap-3">
                      {IconComp ? (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[#E5142B]/35 bg-[#E5142B]/15 text-[#E5142B]">
                          <IconComp className="h-4 w-4" aria-hidden="true" />
                        </span>
                      ) : null}
                      <p className="text-sm font-bold leading-tight">
                        <InlineEditable
                          value={item.title || 'Skill'}
                          onCommit={(nextTitle) => {
                            const updated = items.map((entry, idx) =>
                              idx === i ? { ...entry, title: nextTitle } : entry,
                            );
                            onPatchProps({ items: updated });
                          }}
                        />
                      </p>
                    </div>
                    {item.description ? (
                      <p className="mt-2 text-[11px] opacity-75">{item.description}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    case 'pricing': {
      const tiers = asArr<{
        name?: string;
        price?: string;
        description?: string;
        ctaLabel?: string;
        featured?: boolean;
      }>(p.tiers);
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-5')}>
          <div>
            <h3 className="font-display text-xl font-bold">
              <InlineEditable
                value={asStr(p.heading, 'Pricing')}
                onCommit={(v) => onCommitProp('heading', v)}
              />
            </h3>
            <p className="mt-1 text-xs opacity-70">
              <InlineEditable
                value={asStr(p.subheading)}
                onCommit={(v) => onCommitProp('subheading', v)}
              />
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {tiers.map((tier, i) => (
              <div
                key={i}
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: tier.featured ? theme.primaryColor : undefined,
                }}
                className="rounded-xl border border-white/10 p-4 text-left"
              >
                <p className="text-xs font-semibold">{tier.name}</p>
                <p className="mt-1 font-display text-xl font-bold">{tier.price}</p>
                <p className="mt-1 text-[11px] opacity-70">{tier.description}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'gallery': {
      const items = asArr<{ caption?: string; imageUrl?: string }>(p.items);
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-4')}>
          <h3 className="font-display text-xl font-bold">
            <InlineEditable
              value={asStr(p.heading, 'Gallery')}
              onCommit={(v) => onCommitProp('heading', v)}
            />
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {items.map((item, i) => (
              <div
                key={i}
                style={{ backgroundColor: theme.surfaceColor }}
                className="overflow-hidden rounded-xl border border-white/10"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.caption ?? 'Gallery item'}
                    className="h-28 w-full object-cover"
                  />
                ) : null}
                <p className="p-2.5 text-[11px] font-medium">{item.caption}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'testimonials': {
      const items = asArr<{ quote?: string; author?: string; role?: string }>(p.items);
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-4')}>
          <h3 className="font-display text-xl font-bold">
            <InlineEditable
              value={asStr(p.heading, 'Testimonials')}
              onCommit={(v) => onCommitProp('heading', v)}
            />
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {items.map((item, i) => (
              <div
                key={i}
                style={{ backgroundColor: theme.surfaceColor }}
                className="rounded-xl border border-white/10 p-4 text-left"
              >
                <p className="text-xs italic opacity-90">&ldquo;{item.quote}&rdquo;</p>
                <p className="mt-2 text-[11px] opacity-70">
                  <strong>{item.author}</strong> &bull; {item.role}
                </p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'contact':
      return (
        <div style={blockStyle} className={cn(padClass, alignClass)}>
          <div
            style={{ backgroundColor: theme.surfaceColor }}
            className="mx-auto max-w-md space-y-3 rounded-2xl border border-white/10 p-5 text-left"
          >
            <h3 className="font-display text-lg font-bold">
              <InlineEditable
                value={asStr(p.heading, 'Contact')}
                onCommit={(v) => onCommitProp('heading', v)}
              />
            </h3>
            <p className="text-xs opacity-75">
              <InlineEditable
                value={asStr(p.subtext)}
                multiline
                onCommit={(v) => onCommitProp('subtext', v)}
              />
            </p>
            <div className="space-y-2 opacity-60">
              <div className="h-8 rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-[11px]">
                Name
              </div>
              <div className="h-8 rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-[11px]">
                Email
              </div>
            </div>
            <span
              style={{
                background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
              }}
              className="inline-block rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              {asStr(p.buttonLabel, 'Send Message')}
            </span>
          </div>
        </div>
      );

    case 'footer':
      return (
        <div
          style={blockStyle}
          className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-5 text-xs opacity-75"
        >
          <InlineEditable
            value={asStr(p.copyright, 'Built with CloudNest')}
            onCommit={(v) => onCommitProp('copyright', v)}
          />
          <span>Links &bull; Privacy</span>
        </div>
      );

    case 'text':
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-2')}>
          <h3 className="font-display text-lg font-bold">
            <InlineEditable
              value={asStr(p.heading, 'Text Heading')}
              onCommit={(v) => onCommitProp('heading', v)}
            />
          </h3>
          <p className="text-xs opacity-75">
            <InlineEditable
              value={asStr(p.body)}
              multiline
              onCommit={(v) => onCommitProp('body', v)}
            />
          </p>
        </div>
      );

    case 'image':
      return (
        <div style={blockStyle} className={cn(padClass, alignClass, 'space-y-2')}>
          {asStr(p.imageUrl) ? (
            <img
              src={asStr(p.imageUrl)}
              alt={asStr(p.alt, 'Image')}
              className="mx-auto max-h-64 rounded-xl object-cover"
            />
          ) : null}
          {asStr(p.caption) ? (
            <p className="text-[11px] opacity-70">
              <InlineEditable
                value={asStr(p.caption)}
                onCommit={(v) => onCommitProp('caption', v)}
              />
            </p>
          ) : null}
        </div>
      );

    case 'button':
      return (
        <div style={blockStyle} className={cn(padClass, alignClass)}>
          <span
            style={{
              background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
            }}
            className="inline-block rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
          >
            <InlineEditable
              value={asStr(p.label, 'Click Me')}
              onCommit={(v) => onCommitProp('label', v)}
            />
          </span>
        </div>
      );

    case 'app_portal': {
      const seedCatalog = asArr<{ title?: string; category?: string; price?: string }>(
        p.seedCatalog,
      );
      return (
        <div style={blockStyle} className={padClass}>
          <div
            style={{ backgroundColor: theme.surfaceColor }}
            className="space-y-3 rounded-2xl border border-[#E5142B]/40 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#E5142B]">
                  Live Full-Stack Portal
                </span>
                <h3 className="font-display text-base font-bold">
                  <InlineEditable
                    value={asStr(p.title, 'Connected App Workspace')}
                    onCommit={(v) => onCommitProp('title', v)}
                  />
                </h3>
              </div>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                Firestore CRUD Connected
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {seedCatalog.slice(0, 3).map((item, idx) => (
                <div key={idx} className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <p className="text-xs font-semibold">{item.title || 'Record'}</p>
                  <p className="text-[10px] opacity-70">
                    {item.category || 'General'} {item.price ? `• ${item.price}` : ''}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-[11px] opacity-70">
              Includes live Search &amp; Filter, User Workflow Form (
              {asStr(p.submissionEntity, 'requests')}), and Staff/Admin Triage Panel.
            </p>
          </div>
        </div>
      );
    }

    case 'section':
    default: {
      const cards = asArr<{ title?: string; badge?: string; meta?: string; description?: string }>(
        p.cards,
      );
      const details = asArr<{ label?: string; value?: string }>(p.details);
      const sectionImage = asStr(p.imageUrl);
      return (
        <div style={blockStyle} className={cn(padClass, alignClass)}>
          <div
            style={{ backgroundColor: theme.surfaceColor }}
            className="space-y-3 rounded-2xl border border-white/10 p-6"
          >
            <div className={cn(sectionImage && 'grid items-center gap-4 md:grid-cols-2')}>
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
                  <InlineEditable
                    value={asStr(p.eyebrow, 'Section')}
                    onCommit={(v) => onCommitProp('eyebrow', v)}
                  />
                </span>
                <h3 className="font-display text-lg font-bold">
                  <InlineEditable
                    value={asStr(p.heading, 'Section Heading')}
                    onCommit={(v) => onCommitProp('heading', v)}
                  />
                </h3>
                <p className="text-xs opacity-75">
                  <InlineEditable
                    value={asStr(p.body)}
                    multiline
                    onCommit={(v) => onCommitProp('body', v)}
                  />
                </p>
              </div>
              {sectionImage ? (
                <img
                  src={sectionImage}
                  alt={asStr(p.imageAlt, asStr(p.heading, 'Section visual'))}
                  className="h-44 w-full rounded-xl object-cover"
                />
              ) : null}
            </div>
            {cards.length > 0 ? (
              <div className="grid gap-2.5 pt-2 sm:grid-cols-3">
                {cards.map((c, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-black/20 p-3 text-left"
                  >
                    <p className="text-xs font-semibold">{c.title}</p>
                    {c.description ? (
                      <p className="mt-1 text-[11px] opacity-70">{c.description}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
            {details.length > 0 ? (
              <div className="grid gap-2 pt-2 sm:grid-cols-2">
                {details.map((d, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-black/20 p-2.5 text-left"
                  >
                    <p className="text-[10px] font-semibold uppercase opacity-60">{d.label}</p>
                    <p className="text-xs opacity-85">{d.value}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      );
    }
  }
}

export function BuilderCanvas({ projectSlug }: { projectSlug: string }) {
  const doc = useBuilderStore((s) => s.document);
  const activePageId = useBuilderStore((s) => s.activePageId);
  const selectedBlockId = useBuilderStore((s) => s.selectedBlockId);
  const device = useBuilderStore((s) => s.device);

  const selectBlock = useBuilderStore((s) => s.selectBlock);
  const addBlock = useBuilderStore((s) => s.addBlock);
  const reorderBlocks = useBuilderStore((s) => s.reorderBlocks);
  const updateBlockProps = useBuilderStore((s) => s.updateBlockProps);
  const duplicateBlock = useBuilderStore((s) => s.duplicateBlock);
  const deleteBlock = useBuilderStore((s) => s.deleteBlock);

  const [draggedBlockIndex, setDraggedBlockIndex] = useState<number | null>(null);
  const [dropOverIndex, setDropOverIndex] = useState<number | null>(null);

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0]!;

  const frameWidth = device === 'mobile' ? '390px' : device === 'tablet' ? '768px' : '100%';

  const handleCanvasDrop = (event: React.DragEvent, targetIndex?: number) => {
    event.preventDefault();
    setDropOverIndex(null);

    const newType = event.dataTransfer.getData('application/x-cloudnest-block') as BuilderBlockType;
    if (newType) {
      addBlock(newType, targetIndex);
      return;
    }

    if (draggedBlockIndex !== null && typeof targetIndex === 'number') {
      reorderBlocks(draggedBlockIndex, targetIndex);
    }
    setDraggedBlockIndex(null);
  };

  return (
    <div
      className="flex h-full flex-col items-center overflow-auto rounded-[14px] border border-border bg-[#08080A] p-4"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => handleCanvasDrop(e)}
    >
      <motion.div
        animate={{ width: frameWidth }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        style={{
          backgroundColor: doc.theme.backgroundColor,
          color: doc.theme.textColor,
        }}
        className="w-full max-w-full overflow-hidden rounded-[14px] border border-[#2A2A30] shadow-card"
      >
        {/* Browser Frame Chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2A2A30] bg-[#0B0B0E] px-4 py-2.5 text-xs text-[#888888]">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E5142B]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#888888]" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-[#2A2A30] bg-[#08080A] px-3 py-1 font-mono text-[11px] text-white">
            <Lock className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            <span className="truncate">
              {projectSlug}.cloudnest.app{activePage.path}
            </span>
          </div>
          <span className="text-[11px] text-[#888888] capitalize">{device}</span>
        </div>

        {/* Blocks Canvas */}
        {activePage.blocks.length === 0 ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium">This page has no blocks yet</p>
            <p className="mt-1 text-xs opacity-70">
              Drag or click any block from the left library to start building.
            </p>
            <button
              type="button"
              onClick={() => addBlock('hero')}
              className="brand-gradient mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Insert Hero Block
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {activePage.blocks.map((block, index) => {
              const selected = block.id === selectedBlockId;
              const isDropTarget = dropOverIndex === index;
              return (
                <div
                  key={block.id}
                  draggable
                  onClick={() => selectBlock(block.id)}
                  onDragStart={(e) => {
                    setDraggedBlockIndex(index);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropOverIndex(index);
                  }}
                  onDragLeave={() => {
                    if (dropOverIndex === index) setDropOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    handleCanvasDrop(e, index);
                  }}
                  onDragEnd={() => {
                    setDraggedBlockIndex(null);
                    setDropOverIndex(null);
                  }}
                  className={cn(
                    'group relative cursor-pointer transition-all',
                    selected && 'ring-2 ring-inset ring-[#E5142B]',
                    isDropTarget && 'border-t-2 border-t-[#E5142B] bg-[#E5142B]/10',
                  )}
                >
                  {/* Floating Block Toolbar */}
                  <div
                    className={cn(
                      'absolute right-2 top-2 z-20 flex items-center gap-1 rounded-[10px] border border-[#2A2A30] bg-[#0B0B0E]/95 px-1.5 py-1 text-[11px] text-white shadow-lg backdrop-blur-md transition-opacity',
                      selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                    )}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <GripVertical className="h-3.5 w-3.5 cursor-grab text-[#888888]" />
                    <span className="px-1 font-medium capitalize text-[#E5142B]">{block.type}</span>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => reorderBlocks(index, index - 1)}
                      aria-label="Move block up"
                      className="rounded p-1 hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index === activePage.blocks.length - 1}
                      onClick={() => reorderBlocks(index, index + 1)}
                      aria-label="Move block down"
                      className="rounded p-1 hover:bg-white/10 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateBlock(block.id)}
                      aria-label="Duplicate block"
                      className="rounded p-1 hover:bg-white/10"
                    >
                      <CopyPlus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBlock(block.id)}
                      aria-label="Delete block"
                      className="rounded p-1 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <BlockCanvasPreview
                    block={block}
                    theme={doc.theme}
                    onCommitProp={(key, val) => updateBlockProps(block.id, { [key]: val })}
                    onPatchProps={(patch) => updateBlockProps(block.id, patch)}
                  />
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
