'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileArchive,
  FileCode2,
  GitBranch,
  Globe,
  LayoutTemplate,
  Loader2,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal';
import { useToast } from '@/hooks/use-toast';
import { WEBSITE_CATEGORIES, type WebsiteCategory } from '@/lib/ai/website-blueprint';
import { slugSchema, type ProjectDoc } from '@/lib/schemas/firestore';
import { cn } from '@/lib/utils/cn';
import { slugifyProjectName } from '@/lib/utils/slug';

type SourceMethod = ProjectDoc['sourceType'];
type FrameworkType = ProjectDoc['framework'];

interface NewProjectWizardProps {
  open: boolean;
  initialMethod?: SourceMethod;
  onOpenChange: (open: boolean) => void;
  onCreated: (project: ProjectDoc) => void;
}

const SOURCE_OPTIONS: Array<{
  id: SourceMethod;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ai',
    title: 'AI Website Generator',
    description: 'Generate a complete, multi-section interactive website from your idea.',
    icon: Sparkles,
  },
  {
    id: 'template',
    title: 'Starter Template',
    description: 'Begin with a curated SaaS, portfolio, bistro, or docs layout.',
    icon: LayoutTemplate,
  },
  {
    id: 'blank',
    title: 'Blank Canvas',
    description: 'Start fresh with the visual block builder or custom HTML.',
    icon: FileCode2,
  },
  {
    id: 'zip',
    title: 'Upload ZIP',
    description: 'Drop a static HTML/CSS/JS or compiled dist/ bundle.',
    icon: FileArchive,
  },
  {
    id: 'github',
    title: 'GitHub Repo',
    description: 'Import and deploy directly from a GitHub repository.',
    icon: GitBranch,
  },
];

const TEMPLATE_CHOICES = [
  { id: 'nebula-saas', label: 'Nebula SaaS Launch' },
  { id: 'monolith-dev', label: 'Monolith Dev Portfolio' },
  { id: 'pulse-links', label: 'Pulse Creator Hub' },
  { id: 'orbit-docs', label: 'Orbit Docs Portal' },
];

const FRAMEWORK_OPTIONS: Array<{
  id: FrameworkType;
  label: string;
  hint: string;
}> = [
  { id: 'static', label: 'Static HTML', hint: 'Plain HTML/CSS/JS or CloudNest visual output' },
  { id: 'react', label: 'React', hint: 'Single-page React build bundle' },
  { id: 'next-export', label: 'Next export', hint: 'Next.js static output (out/)' },
  { id: 'vite', label: 'Vite', hint: 'Vite static bundle (dist/)' },
];

export function NewProjectWizard({
  open,
  initialMethod = 'template',
  onOpenChange,
  onCreated,
}: NewProjectWizardProps) {
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sourceType, setSourceType] = useState<SourceMethod>(initialMethod);
  const [templateId, setTemplateId] = useState<string>('nebula-saas');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [framework, setFramework] = useState<FrameworkType>('static');
  const [description, setDescription] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCategory, setAiCategory] = useState<'auto' | WebsiteCategory>('auto');
  const [aiPages, setAiPages] = useState<string[]>(['About', 'Contact']);
  const [aiMode, setAiMode] = useState<'auto' | 'dark' | 'light'>('auto');
  const [aiPrimaryColor, setAiPrimaryColor] = useState('#E5142B');
  const [submitting, setSubmitting] = useState(false);

  const [slugChecking, setSlugChecking] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{
    checkedSlug: string;
    available: boolean;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setStep(1);
      setSourceType(initialMethod);
      setName('');
      setSlug('');
      setSlugEditedManually(false);
      setFramework('static');
      setDescription('');
      setAiPrompt('');
      setAiCategory('auto');
      setAiPages(['About', 'Contact']);
      setAiMode('auto');
      setAiPrimaryColor('#E5142B');
      setSlugStatus(null);
    }
  }, [open, initialMethod]);

  useEffect(() => {
    if (!slugEditedManually) {
      setSlug(name.trim() ? slugifyProjectName(name) : '');
    }
  }, [name, slugEditedManually]);

  useEffect(() => {
    if (!open || step !== 2) return;

    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      setSlugStatus(null);
      return;
    }

    const formatCheck = slugSchema.safeParse(normalized);
    if (!formatCheck.success) {
      setSlugStatus({
        checkedSlug: normalized,
        available: false,
        reason: formatCheck.error.issues[0]?.message ?? 'Invalid slug',
      });
      return;
    }

    let cancelled = false;
    setSlugChecking(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/projects/check-slug?slug=${encodeURIComponent(normalized)}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          available?: boolean;
          reason?: string;
          error?: string;
        };
        if (cancelled) return;

        if (!res.ok) {
          setSlugStatus({
            checkedSlug: normalized,
            available: false,
            reason: data.error ?? 'Could not verify slug availability.',
          });
        } else {
          setSlugStatus({
            checkedSlug: normalized,
            available: Boolean(data.available),
            reason: data.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setSlugStatus({
            checkedSlug: normalized,
            available: false,
            reason: 'Network error checking slug.',
          });
        }
      } finally {
        if (!cancelled) setSlugChecking(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, step, slug]);

  const canProceedStep2 =
    name.trim().length >= 2 &&
    slug.trim().length >= 3 &&
    !slugChecking &&
    slugStatus?.checkedSlug === slug.trim().toLowerCase() &&
    slugStatus.available;

  const handleCreate = async () => {
    setSubmitting(true);
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          description: description.trim(),
          sourceType,
          framework,
          templateId: sourceType === 'template' ? templateId : null,
          ...(sourceType === 'ai'
            ? {
                ...(aiPrompt.trim() ? { aiPrompt: aiPrompt.trim() } : {}),
                aiOptions: {
                  category: aiCategory,
                  requiredPages: aiPages,
                  preferredMode: aiMode,
                  preferredPrimaryColor: aiPrimaryColor,
                },
              }
            : {}),
        }),
      });

      const data = (await response.json()) as { project?: ProjectDoc; error?: string };
      if (!response.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to create project.');
      }

      toast.success(`Project "${data.project.name}" created!`);
      onCreated(data.project);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-2xl">
        <ModalHeader>
          <div className="mb-1 flex items-center gap-2">
            <Badge variant="gradient">Step {step} of 3</Badge>
            <span className="text-xs text-muted-foreground">
              {step === 1
                ? 'Choose creation method'
                : step === 2
                  ? 'Name & reserve unique slug'
                  : 'Framework & confirm'}
            </span>
          </div>
          <ModalTitle>Create New CloudNest Site</ModalTitle>
          <ModalDescription>
            Reserve a unique <code>&lt;slug&gt;.cloudnest.app</code> namespace and initialize your
            workspace.
          </ModalDescription>
        </ModalHeader>

        {/* Step Indicator Bar */}
        <div className="grid grid-cols-3 gap-2" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={cn(
                'h-1.5 rounded-full transition-all',
                idx <= step ? 'brand-gradient' : 'bg-secondary',
              )}
            />
          ))}
        </div>

        {/* Step 1: Method */}
        {step === 1 ? (
          <div className="space-y-4 py-2">
            <div className="grid gap-3 sm:grid-cols-2">
              {SOURCE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = sourceType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceType(opt.id)}
                    className={cn(
                      'flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selected
                        ? 'border-[#E5142B] bg-[#E5142B]/10 shadow-glow-sm'
                        : 'border-border bg-background/60 hover:border-[#E5142B]/40',
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E5142B]/25 bg-[#E5142B]/10 text-[#E5142B]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{opt.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{opt.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {sourceType === 'template' ? (
              <div className="space-y-2 rounded-[14px] border border-border bg-background/60 p-4">
                <p className="text-xs font-medium text-foreground">Select Starter Blueprint</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {TEMPLATE_CHOICES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTemplateId(tpl.id)}
                      className={cn(
                        'rounded-[10px] border px-3 py-2 text-left text-xs font-medium transition-colors',
                        templateId === tpl.id
                          ? 'border-[#E5142B] bg-[#E5142B]/15 text-foreground'
                          : 'border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Step 2: Name + Unique Slug */}
        {step === 2 ? (
          <div className="space-y-4 py-2">
            <Input
              label={
                sourceType === 'ai'
                  ? 'Application / Website Title (Just enter a title!)'
                  : 'Project Name'
              }
              placeholder={
                sourceType === 'ai'
                  ? 'e.g. Hospital Management System, Job Portal, E-Commerce Platform'
                  : 'Aurora Design Studio'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />

            {sourceType === 'ai' ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">
                  Or pick an example title — CloudNest auto-discovers modules, roles, database
                  schemas, and connected APIs from the title alone:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Hospital Management System',
                    'Restaurant Management Website',
                    'E-Commerce Platform',
                    'College Management System',
                    'Online Learning Platform',
                    'Job Portal',
                    'Library Management System',
                    'Hotel Booking Platform',
                    'Real Estate Management Platform',
                    'Event Management System',
                    'Gym Management Website',
                    'Travel Booking Website',
                  ].map((exampleTitle) => (
                    <button
                      key={exampleTitle}
                      type="button"
                      onClick={() => setName(exampleTitle)}
                      className="rounded-lg border border-border/80 bg-background/60 px-2 py-1 text-[10px] font-medium text-muted-foreground transition hover:border-[#E5142B] hover:text-foreground"
                    >
                      {exampleTitle}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-2">
              <Input
                label="Unique Subdomain Slug"
                leftIcon={<Globe className="h-4 w-4" />}
                placeholder="aurora-design-studio"
                value={slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                hint={`Local URL: /s/${slug || 'your-site'} • Cloud: https://${slug || 'your-site'}.cloudnest.app`}
              />

              <div className="flex min-h-[24px] items-center gap-2 text-xs" aria-live="polite">
                {slugChecking ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Checking slug availability in Firestore...
                  </span>
                ) : slugStatus?.checkedSlug === slug.trim().toLowerCase() ? (
                  slugStatus.available ? (
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <code>{slug}.cloudnest.app</code> is available!
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-red-400">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {slugStatus.reason ?? 'Slug unavailable.'}
                    </span>
                  )
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {/* Step 3: Framework & Summary */}
        {step === 3 ? (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">Framework Type</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {FRAMEWORK_OPTIONS.map((fw) => (
                  <button
                    key={fw.id}
                    type="button"
                    onClick={() => setFramework(fw.id)}
                    className={cn(
                      'flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all',
                      framework === fw.id
                        ? 'border-[#E5142B] bg-[#E5142B]/10 shadow-glow-sm'
                        : 'border-border bg-background/60 hover:border-[#E5142B]/40',
                    )}
                  >
                    <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{fw.label}</p>
                      <p className="text-[11px] text-muted-foreground">{fw.hint}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Description (optional)"
              placeholder="Short summary of this website..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            {sourceType === 'ai' ? (
              <div className="space-y-3 rounded-[14px] border border-border/80 bg-background/50 p-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      className="block text-xs font-medium text-foreground"
                      htmlFor="ai-site-category"
                    >
                      Website Category
                    </label>
                    <select
                      id="ai-site-category"
                      value={aiCategory}
                      onChange={(e) => setAiCategory(e.target.value as 'auto' | WebsiteCategory)}
                      className="h-9 w-full rounded-[10px] border border-border bg-card px-3 text-xs capitalize text-foreground"
                    >
                      <option value="auto">Auto-detect from title &amp; prompt</option>
                      {WEBSITE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label
                        className="block text-xs font-medium text-foreground"
                        htmlFor="ai-theme-mode"
                      >
                        Theme Mode
                      </label>
                      <select
                        id="ai-theme-mode"
                        value={aiMode}
                        onChange={(e) => setAiMode(e.target.value as 'auto' | 'dark' | 'light')}
                        className="h-9 w-full rounded-[10px] border border-border bg-card px-2.5 text-xs text-foreground"
                      >
                        <option value="auto">Auto</option>
                        <option value="dark">Dark</option>
                        <option value="light">Light</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        className="block text-xs font-medium text-foreground"
                        htmlFor="ai-primary-color"
                      >
                        Brand Color
                      </label>
                      <input
                        id="ai-primary-color"
                        type="color"
                        value={aiPrimaryColor}
                        onChange={(e) => setAiPrimaryColor(e.target.value)}
                        className="h-9 w-full cursor-pointer rounded-[10px] border border-border bg-card p-1"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-foreground">
                    Additional Pages to Generate
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['About', 'Catalog', 'Gallery', 'Contact'].map((pageLabel) => {
                      const active = aiPages.includes(pageLabel);
                      return (
                        <button
                          key={pageLabel}
                          type="button"
                          onClick={() =>
                            setAiPages((prev) =>
                              prev.includes(pageLabel)
                                ? prev.filter((item) => item !== pageLabel)
                                : [...prev, pageLabel],
                            )
                          }
                          className={cn(
                            'rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors',
                            active
                              ? 'border-[#E5142B] bg-[#E5142B]/15 text-foreground'
                              : 'border-border bg-background text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {pageLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    className="block text-xs font-medium text-foreground"
                    htmlFor="ai-site-prompt"
                  >
                    Optional Requirements &amp; Custom Notes (Leave blank to auto-discover from
                    title)
                  </label>
                  <textarea
                    id="ai-site-prompt"
                    rows={3}
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Optional — leave empty to auto-discover all modules, user roles, database collections, pages, and workflows directly from your project title."
                    className="w-full rounded-[12px] border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#E5142B] focus:outline-none"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Automatically builds a validated full-stack architecture blueprint, connected
                    Firestore CRUD portal (`/api/app-runtime`), Admin Panel, role workflows, and
                    self-verification report.
                  </p>
                </div>
              </div>
            ) : null}

            <div className="rounded-[14px] border border-[#E5142B]/25 bg-background/60 p-4 text-xs">
              <p className="mb-2 flex items-center gap-1.5 font-semibold text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                Summary
              </p>
              <div className="grid gap-1.5 text-muted-foreground sm:grid-cols-2">
                <span>
                  Name: <strong className="text-foreground">{name}</strong>
                </span>
                <span>
                  Slug: <code className="text-[#E5142B]">/s/{slug}</code>
                </span>
                <span>
                  Source: <strong className="capitalize text-foreground">{sourceType}</strong>
                </span>
                <span>
                  Framework: <strong className="text-foreground">{framework}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <ModalFooter className="justify-between sm:justify-between">
          <div>
            {step > 1 ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                disabled={submitting}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            ) : (
              <ModalClose asChild>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </ModalClose>
            )}
          </div>

          <div>
            {step === 1 ? (
              <Button type="button" variant="gradient" onClick={() => setStep(2)}>
                Next: Name &amp; Slug
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : step === 2 ? (
              <Button
                type="button"
                variant="gradient"
                disabled={!canProceedStep2}
                onClick={() => setStep(3)}
              >
                Next: Framework
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="gradient"
                loading={submitting}
                onClick={() => void handleCreate()}
              >
                <Rocket className="h-4 w-4" aria-hidden="true" />
                Create Project
              </Button>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
