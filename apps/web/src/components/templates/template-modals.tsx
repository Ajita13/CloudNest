'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Layers,
  Loader2,
  Monitor,
  Rocket,
  Smartphone,
  Tablet,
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
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import { slugSchema, type ProjectDoc } from '@/lib/schemas/firestore';
import type { TemplateDoc } from '@/lib/schemas/templates';
import { slugifyProjectName } from '@/lib/utils/slug';

export function TemplatePreviewModal({
  template,
  onOpenChange,
  onUseTemplate,
}: {
  template: TemplateDoc | null;
  onOpenChange: (open: boolean) => void;
  onUseTemplate: (template: TemplateDoc) => void;
}) {
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  if (!template) return null;

  const width = device === 'mobile' ? '390px' : device === 'tablet' ? '768px' : '100%';

  return (
    <Modal open={Boolean(template)} onOpenChange={onOpenChange}>
      <ModalContent className="flex h-[88vh] max-w-6xl flex-col overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-6 py-4 pr-12">
          <div>
            <div className="flex items-center gap-2">
              <ModalTitle>{template.name}</ModalTitle>
              <Badge variant="default">{template.category}</Badge>
            </div>
            <ModalDescription className="mt-0.5 text-xs">{template.description}</ModalDescription>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-1 rounded-xl border border-border/70 bg-background/40 p-0.5 sm:flex">
              <Button
                type="button"
                size="icon"
                variant={device === 'desktop' ? 'secondary' : 'ghost'}
                className="h-7 w-8 rounded-lg"
                aria-label="Desktop preview"
                onClick={() => setDevice('desktop')}
              >
                <Monitor className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant={device === 'tablet' ? 'secondary' : 'ghost'}
                className="h-7 w-8 rounded-lg"
                aria-label="Tablet preview"
                onClick={() => setDevice('tablet')}
              >
                <Tablet className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant={device === 'mobile' ? 'secondary' : 'ghost'}
                className="h-7 w-8 rounded-lg"
                aria-label="Mobile preview"
                onClick={() => setDevice('mobile')}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Button
              type="button"
              variant="gradient"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onUseTemplate(template);
              }}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Use this template
            </Button>
          </div>
        </div>

        <div className="flex flex-1 justify-center overflow-auto bg-[#08080A] p-4">
          <div
            style={{ width }}
            className="h-full max-w-full overflow-hidden rounded-[14px] border border-[#2A2A30] bg-[#0B0B0E] shadow-card transition-[width] duration-200"
          >
            <iframe
              src={`/api/templates/${template.id}/preview/index.html`}
              title={`${template.name} live preview`}
              sandbox="allow-scripts allow-same-origin"
              className="h-full w-full"
            />
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}

export function UseTemplateModal({
  template,
  onOpenChange,
  onCloned,
  onDeployed,
}: {
  template: TemplateDoc | null;
  onOpenChange: (open: boolean) => void;
  onCloned: (project: ProjectDoc) => void;
  onDeployed?: (project: ProjectDoc, deployment: EnrichedDeployment) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<'draft' | 'deploy' | null>(null);
  const submitting = submittingAction !== null;
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [slugStatus, setSlugStatus] = useState<{
    checkedSlug: string;
    available: boolean;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    if (template) {
      setName(template.name);
      setSlug(slugifyProjectName(template.name));
      setSlugEdited(false);
      setSlugStatus(null);
    }
  }, [template]);

  useEffect(() => {
    if (template && !slugEdited) {
      setSlug(name.trim() ? slugifyProjectName(name) : '');
    }
  }, [name, slugEdited, template]);

  useEffect(() => {
    if (!template) return;
    const normalized = slug.trim().toLowerCase();
    if (!normalized) {
      setSlugStatus(null);
      return;
    }

    const parsed = slugSchema.safeParse(normalized);
    if (!parsed.success) {
      setSlugStatus({
        checkedSlug: normalized,
        available: false,
        reason: parsed.error.issues[0]?.message ?? 'Invalid slug',
      });
      return;
    }

    let cancelled = false;
    setCheckingSlug(true);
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
        setSlugStatus({
          checkedSlug: normalized,
          available: Boolean(data.available),
          reason: data.reason ?? data.error,
        });
      } catch {
        if (!cancelled) {
          setSlugStatus({
            checkedSlug: normalized,
            available: false,
            reason: 'Unable to check slug availability.',
          });
        }
      } finally {
        if (!cancelled) setCheckingSlug(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [template, slug]);

  if (!template) return null;

  const canSubmit =
    name.trim().length >= 2 &&
    !checkingSlug &&
    slugStatus?.checkedSlug === slug.trim().toLowerCase() &&
    slugStatus.available;

  const handleClone = async (deployImmediately: boolean) => {
    if (!canSubmit || submitting) return;

    setSubmittingAction(deployImmediately ? 'deploy' : 'draft');
    try {
      const response = await fetch(`/api/templates/${template.id}/clone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          deployImmediately,
        }),
      });
      const data = (await response.json()) as {
        project?: ProjectDoc;
        deployment?: EnrichedDeployment | null;
        error?: string;
      };
      if (!response.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to clone template.');
      }

      if (deployImmediately && data.deployment && onDeployed) {
        toast.success(`Deployed "${template.name}" live!`);
        onOpenChange(false);
        onDeployed(data.project, data.deployment);
      } else {
        toast.success(`Cloned "${template.name}" into your workspace!`);
        onOpenChange(false);
        onCloned(data.project);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to clone template.');
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <Modal open={Boolean(template)} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md">
        <ModalHeader>
          <Badge variant="default" className="mb-1 w-fit">
            {template.category}
          </Badge>
          <ModalTitle>Use &ldquo;{template.name}&rdquo;</ModalTitle>
          <ModalDescription>
            Clones the template&apos;s HTML/CSS files into Storage and opens the visual builder.
          </ModalDescription>
        </ModalHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleClone(true);
          }}
          className="space-y-4"
        >
          <Input
            label="Project Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />

          <div className="space-y-1.5">
            <Input
              label="Unique Subdomain Slug"
              leftIcon={<Globe className="h-4 w-4" />}
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
              }}
              hint={`Live URL: /s/${slug || 'your-site'}`}
            />

            <div className="flex min-h-[20px] items-center gap-1.5 text-xs">
              {checkingSlug ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Checking slug...
                </span>
              ) : slugStatus?.checkedSlug === slug.trim().toLowerCase() ? (
                slugStatus.available ? (
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Available!
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-red-400">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {slugStatus.reason ?? 'Unavailable'}
                  </span>
                )
              ) : null}
            </div>
          </div>

          <ModalFooter className="flex-wrap gap-2">
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={submitting}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="button"
              variant="outline"
              disabled={!canSubmit || submitting}
              loading={submittingAction === 'draft'}
              onClick={() => void handleClone(false)}
            >
              Clone as Draft
            </Button>
            <Button
              type="submit"
              variant="default"
              disabled={!canSubmit || submitting}
              loading={submittingAction === 'deploy'}
            >
              <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
              One-Click Deploy
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
