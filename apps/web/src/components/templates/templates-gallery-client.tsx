'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, Layers, LayoutTemplate, Search, Sparkles } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import {
  TEMPLATE_CATEGORIES,
  type TemplateCategory,
  type TemplateDoc,
} from '@/lib/schemas/templates';
import { TemplatePreviewModal, UseTemplateModal } from './template-modals';

const TEMPLATES_PAGE_SIZE = 9;

export function TemplatesGalleryClient() {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateDoc[]>([]);
  const [source, setSource] = useState<'firestore' | 'builtin'>('builtin');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | TemplateCategory>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'name'>('featured');
  const [page, setPage] = useState(1);
  const [previewTemplate, setPreviewTemplate] = useState<TemplateDoc | null>(null);
  const [cloneTemplate, setCloneTemplate] = useState<TemplateDoc | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/templates', { cache: 'no-store' });
      const data = (await response.json()) as {
        templates?: TemplateDoc[];
        source?: 'firestore' | 'builtin';
        error?: string;
      };
      if (!response.ok || !data.templates) {
        throw new Error(data.error ?? `Failed to load templates (${response.status})`);
      }
      setTemplates(data.templates);
      setSource(data.source ?? 'builtin');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load templates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = templates.filter((tpl) => {
      if (category !== 'All' && tpl.category !== category) return false;
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    if (sortBy === 'name') {
      return [...matched].sort((a, b) => a.name.localeCompare(b.name));
    }
    return matched;
  }, [templates, search, category, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, category, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / TEMPLATES_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedTemplates = filtered.slice(
    (currentPage - 1) * TEMPLATES_PAGE_SIZE,
    currentPage * TEMPLATES_PAGE_SIZE,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Templates Gallery
            </h1>
            <Badge variant="gradient">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {templates.length} Blueprints
            </Badge>
            <Badge variant="outline">
              {source === 'firestore' ? 'Firestore + Storage' : 'Built-in Catalog'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Preview responsive designs live and clone any template directly into the visual builder.
          </p>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="glass-card space-y-3 rounded-2xl p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full max-w-md">
            <Input
              placeholder="Search templates by name, category, or tag..."
              leftIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search templates"
            />
          </div>
          <select
            aria-label="Sort templates"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'name')}
            className="h-9 rounded-2xl border border-input bg-background/60 px-3 text-xs font-medium text-foreground"
          >
            <option value="featured">Featured order</option>
            <option value="name">Name (A-Z)</option>
          </select>
        </div>

        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter by template category"
        >
          {(['All', ...TEMPLATE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
                category === cat
                  ? 'brand-gradient text-white shadow-glow-sm'
                  : 'border border-border/60 bg-background/40 text-muted-foreground hover:text-foreground'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <PageSkeleton cards={6} label="Loading templates gallery" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadTemplates()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="No matching templates"
          description="Try resetting your category filter or search keyword."
          action={
            <Button
              type="button"
              variant="glass"
              onClick={() => {
                setSearch('');
                setCategory('All');
              }}
            >
              Show All Templates
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {paginatedTemplates.map((tpl, index) => (
              <motion.div
                key={tpl.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.25) }}
              >
                <Card hoverGlow className="flex h-full flex-col overflow-hidden">
                  <div className="group relative aspect-[16/10] overflow-hidden border-b border-border bg-[#0B0B0E]">
                    <img
                      src={tpl.previewImageUrl}
                      alt={`${tpl.name} preview`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                      <Badge variant="default" className="backdrop-blur-md">
                        {tpl.category}
                      </Badge>
                      {tpl.featured ? <Badge variant="gradient">Featured</Badge> : null}
                    </div>
                  </div>

                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{tpl.name}</CardTitle>
                    <CardDescription className="line-clamp-2 text-xs leading-relaxed">
                      {tpl.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="mt-auto space-y-4 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {tpl.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        onClick={() => setPreviewTemplate(tpl)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Live Preview
                      </Button>
                      <Button
                        type="button"
                        variant="gradient"
                        size="sm"
                        onClick={() => setCloneTemplate(tpl)}
                      >
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        Use Template
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
          <PaginationControls
            page={currentPage}
            pageSize={TEMPLATES_PAGE_SIZE}
            totalItems={filtered.length}
            onPageChange={setPage}
            itemLabel="templates"
          />
        </div>
      )}

      <TemplatePreviewModal
        template={previewTemplate}
        onOpenChange={(open) => {
          if (!open) setPreviewTemplate(null);
        }}
        onUseTemplate={(tpl) => setCloneTemplate(tpl)}
      />

      <UseTemplateModal
        template={cloneTemplate}
        onOpenChange={(open) => {
          if (!open) setCloneTemplate(null);
        }}
        onCloned={(project) => {
          router.push(`/dashboard/projects/${project.id}?tab=builder`);
        }}
        onDeployed={(_project, deployment) => {
          router.push(`/dashboard/deployments/${deployment.id}`);
        }}
      />
    </div>
  );
}
