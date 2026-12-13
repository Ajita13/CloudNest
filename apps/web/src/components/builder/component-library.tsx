'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  Cpu,
  CreditCard,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  Mail,
  MessageSquareQuote,
  MousePointerClick,
  PanelBottom,
  PanelTop,
  Plus,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { BUILDER_LIBRARY_ITEMS } from '@/lib/builder/defaults';
import type { BuilderBlockType } from '@/lib/builder/types';
import { cn } from '@/lib/utils/cn';
import { useBuilderStore } from '@/store/use-builder-store';

const iconByType: Record<BuilderBlockType, React.ComponentType<{ className?: string }>> = {
  navbar: PanelTop,
  hero: Sparkles,
  features: LayoutGrid,
  pricing: CreditCard,
  gallery: Images,
  testimonials: MessageSquareQuote,
  contact: Mail,
  footer: PanelBottom,
  text: Type,
  image: ImageIcon,
  button: MousePointerClick,
  section: Box,
  app_portal: Cpu,
};

export function ComponentLibrary({ onOpenPagesModal }: { onOpenPagesModal: () => void }) {
  const [search, setSearch] = useState('');
  const addBlock = useBuilderStore((s) => s.addBlock);
  const pages = useBuilderStore((s) => s.document.pages);
  const activePageId = useBuilderStore((s) => s.activePageId);
  const selectPage = useBuilderStore((s) => s.selectPage);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return BUILDER_LIBRARY_ITEMS;
    return BUILDER_LIBRARY_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [search]);

  return (
    <aside
      aria-label="Component library and pages"
      className="glass-card flex h-full flex-col overflow-hidden rounded-2xl"
    >
      {/* Pages Quick Switcher */}
      <div className="border-b border-border/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Pages ({pages.length})
          </span>
          <button
            type="button"
            onClick={onOpenPagesModal}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-[#E5142B] hover:bg-[#E5142B]/15"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Manage
          </button>
        </div>

        <div className="max-h-28 space-y-1 overflow-y-auto">
          {pages.map((page) => {
            const active = page.id === activePageId;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => selectPage(page.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-xs transition-colors',
                  active
                    ? 'bg-[#E5142B]/15 font-medium text-foreground ring-1 ring-[#E5142B]/40'
                    : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <FileText className="h-3 w-3 shrink-0 text-[#E5142B]" aria-hidden="true" />
                  <span className="truncate">{page.name}</span>
                </span>
                <span className="font-mono text-[10px] opacity-75">{page.path}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Component Search */}
      <div className="border-b border-border/60 p-3">
        <Input
          placeholder="Search 12 blocks..."
          leftIcon={<Search className="h-3.5 w-3.5" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 text-xs"
          aria-label="Filter builder components"
        />
      </div>

      {/* Component Library Grid */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Drag or click to insert
        </p>

        <div className="grid grid-cols-2 gap-2">
          {filtered.map((item) => {
            const Icon = iconByType[item.type];
            return (
              <button
                key={item.type}
                type="button"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('application/x-cloudnest-block', item.type);
                  event.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => addBlock(item.type)}
                title={item.description}
                className="group flex flex-col items-start gap-2 rounded-[12px] border border-border bg-background/60 p-3 text-left transition-all hover:border-[#E5142B]/50 hover:bg-[#E5142B]/5 hover:shadow-glow-sm active:scale-[0.98]"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5142B]/25 bg-[#E5142B]/10 text-[#E5142B]">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <GripVertical
                    className="h-3.5 w-3.5 text-muted-foreground opacity-40 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">{item.label}</p>
                  <p className="text-[10px] text-muted-foreground">{item.category}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
