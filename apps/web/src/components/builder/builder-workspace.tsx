'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Eye,
  FileText,
  Loader2,
  Maximize2,
  Monitor,
  Redo2,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Undo2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { compileBuilderPreviewHtml } from '@/lib/builder/compiler';
import {
  builderDocumentSchema,
  type BuilderBlock,
  type BuilderDocument,
} from '@/lib/builder/types';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { useBuilderStore } from '@/store/use-builder-store';
import { BuilderCanvas } from './builder-canvas';
import { ComponentLibrary } from './component-library';
import { PagesManagerModal } from './pages-manager-modal';
import { PropertiesInspector } from './properties-inspector';

interface BuilderWorkspaceProps {
  project: ProjectDoc;
  onDraftSaved?: (savedDoc: BuilderDocument) => void;
  onExported?: () => void;
}

export function BuilderWorkspace({ project, onDraftSaved, onExported }: BuilderWorkspaceProps) {
  const toast = useToast();
  const [pagesOpen, setPagesOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState(project.description || '');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPageId, setPreviewPageId] = useState<string>('');
  const [previewWidth, setPreviewWidth] = useState<'full' | 'desktop' | 'tablet' | 'mobile'>(
    'full',
  );
  const [sectionRegenBlock, setSectionRegenBlock] = useState<BuilderBlock | null>(null);
  const [sectionRegenPrompt, setSectionRegenPrompt] = useState('');
  const [sectionRegenerating, setSectionRegenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const onDraftSavedRef = useRef(onDraftSaved);
  const lastInitKeyRef = useRef<string | null>(null);
  const isDeleting = project.status === 'deleting';

  useEffect(() => {
    onDraftSavedRef.current = onDraftSaved;
  }, [onDraftSaved]);

  const doc = useBuilderStore((s) => s.document);
  const activePageId = useBuilderStore((s) => s.activePageId);
  const device = useBuilderStore((s) => s.device);
  const past = useBuilderStore((s) => s.past);
  const future = useBuilderStore((s) => s.future);
  const isDirty = useBuilderStore((s) => s.isDirty);
  const saveStatus = useBuilderStore((s) => s.saveStatus);

  const initDocument = useBuilderStore((s) => s.initDocument);
  const setDevice = useBuilderStore((s) => s.setDevice);
  const undo = useBuilderStore((s) => s.undo);
  const redo = useBuilderStore((s) => s.redo);
  const replaceBlock = useBuilderStore((s) => s.replaceBlock);
  const setSaveStatus = useBuilderStore((s) => s.setSaveStatus);
  const markSaved = useBuilderStore((s) => s.markSaved);

  useEffect(() => {
    const parsed = project.builderState
      ? builderDocumentSchema.safeParse(project.builderState)
      : null;
    const savedDoc = parsed?.success ? parsed.data : null;
    const initKey = `${project.id}:${project.name}:${JSON.stringify(savedDoc)}`;
    const state = useBuilderStore.getState();

    // Initialize when opening a project or when saved server state changed cleanly without clobbering unsaved edits
    if (state.projectId !== project.id || (!state.isDirty && lastInitKeyRef.current !== initKey)) {
      lastInitKeyRef.current = initKey;
      initDocument(project.id, project.name, savedDoc);
    }
  }, [project.id, project.name, project.builderState, initDocument]);

  const persistDraft = useCallback(
    async (targetDoc: BuilderDocument, keepalive = false) => {
      if (isDeleting) return false;
      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/projects/${project.id}/builder`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(targetDoc),
          keepalive,
        });
        if (!res.ok) throw new Error('Save failed');
        lastInitKeyRef.current = `${project.id}:${project.name}:${JSON.stringify(targetDoc)}`;
        markSaved();
        onDraftSavedRef.current?.(targetDoc);
        return true;
      } catch {
        setSaveStatus('error');
        return false;
      }
    },
    [isDeleting, project.id, project.name, setSaveStatus, markSaved],
  );

  // Keyboard Undo / Redo
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  // Fast debounced auto-save draft to Firestore
  useEffect(() => {
    if (!isDirty || isDeleting) return;

    const timer = setTimeout(() => {
      void persistDraft(doc);
    }, 500);

    return () => clearTimeout(timer);
  }, [isDirty, isDeleting, doc, persistDraft]);

  // Flush unsaved draft edits on browser refresh/close or tab unmount
  useEffect(() => {
    const flushIfDirty = () => {
      if (isDeleting) return;
      const state = useBuilderStore.getState();
      if (state.projectId !== project.id || !state.isDirty) return;
      void fetch(`/api/projects/${project.id}/builder`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.document),
        keepalive: true,
      });
      onDraftSavedRef.current?.(state.document);
    };

    window.addEventListener('pagehide', flushIfDirty);
    return () => {
      window.removeEventListener('pagehide', flushIfDirty);
      flushIfDirty();
    };
  }, [isDeleting, project.id]);

  const handleManualSave = async () => {
    if (isDeleting) return;
    const ok = await persistDraft(doc);
    if (ok) {
      toast.success('Builder draft saved.');
    } else {
      toast.error('Failed to save builder draft.');
    }
  };

  const handleExportHtmlCss = async () => {
    if (isDeleting) return;
    setExporting(true);
    try {
      const response = await fetch(`/api/projects/${project.id}/builder/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(doc),
      });
      const data = (await response.json()) as {
        exportedFiles?: Array<{ path: string }>;
        error?: string;
      };
      if (!response.ok || !data.exportedFiles) {
        throw new Error(data.error ?? 'Failed to export HTML/CSS.');
      }

      lastInitKeyRef.current = `${project.id}:${project.name}:${JSON.stringify(doc)}`;
      markSaved();
      onDraftSavedRef.current?.(doc);
      toast.success(`Exported ${data.exportedFiles.length} clean HTML/CSS file(s) to Storage!`);
      onExported?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleAiGenerateSite = async () => {
    if (isDeleting) return;
    setAiGenerating(true);
    try {
      const response = await fetch('/api/ai/generate-site', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          projectName: project.name,
          prompt: aiPrompt.trim() || project.description || '',
        }),
      });
      const data = (await response.json()) as {
        builderState?: BuilderDocument;
        domain?: string;
        error?: string;
      };
      if (!response.ok || !data.builderState) {
        throw new Error(data.error ?? 'AI website generation failed.');
      }

      lastInitKeyRef.current = `${project.id}:${project.name}:${JSON.stringify(data.builderState)}`;
      initDocument(project.id, project.name, data.builderState);
      markSaved();
      onDraftSavedRef.current?.(data.builderState);
      onExported?.();
      setAiModalOpen(false);
      toast.success(
        `Generated full ${data.domain ?? 'multi-section'} website and exported HTML/CSS!`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate website.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleRegenerateSelectedSection = async () => {
    if (!sectionRegenBlock || isDeleting) return;
    setSectionRegenerating(true);
    try {
      const response = await fetch('/api/ai/generate-site', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          projectName: project.name,
          prompt:
            sectionRegenPrompt.trim() ||
            `Improve this ${sectionRegenBlock.type} section for ${project.name}.`,
          targetSectionId: sectionRegenBlock.id,
          currentDocument: doc,
        }),
      });
      const data = (await response.json()) as {
        regeneratedBlock?: BuilderBlock;
        error?: string;
      };
      if (!response.ok || !data.regeneratedBlock) {
        throw new Error(data.error ?? 'Failed to regenerate section.');
      }
      replaceBlock(sectionRegenBlock.id, data.regeneratedBlock);
      setSectionRegenBlock(null);
      setSectionRegenPrompt('');
      toast.success(
        `Regenerated ${sectionRegenBlock.type} section! Save Draft or Export when ready.`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Section regeneration failed.');
    } finally {
      setSectionRegenerating(false);
    }
  };

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0]!;
  const resolvedPreviewPageId = previewPageId || activePage.id;
  const previewSrcDoc = previewOpen
    ? compileBuilderPreviewHtml(
        doc,
        resolvedPreviewPageId,
        typeof window !== 'undefined' ? window.location.origin : undefined,
      )
    : '';

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="glass" size="sm" onClick={() => setPagesOpen(true)}>
            <FileText className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            {activePage.name} ({activePage.path})
          </Button>

          <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-background/40 p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg"
              disabled={past.length === 0}
              onClick={undo}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg"
              disabled={future.length === 0}
              onClick={redo}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Device Switcher */}
        <div
          className="flex items-center gap-1 rounded-xl border border-border/70 bg-background/40 p-0.5"
          role="group"
          aria-label="Preview viewport device"
        >
          <Button
            type="button"
            variant={device === 'desktop' ? 'secondary' : 'ghost'}
            size="icon"
            className="h-7 w-8 rounded-lg"
            aria-label="Desktop viewport"
            aria-pressed={device === 'desktop'}
            onClick={() => setDevice('desktop')}
          >
            <Monitor className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant={device === 'tablet' ? 'secondary' : 'ghost'}
            size="icon"
            className="h-7 w-8 rounded-lg"
            aria-label="Tablet viewport"
            aria-pressed={device === 'tablet'}
            onClick={() => setDevice('tablet')}
          >
            <Tablet className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant={device === 'mobile' ? 'secondary' : 'ghost'}
            size="icon"
            className="h-7 w-8 rounded-lg"
            aria-label="Mobile viewport"
            aria-pressed={device === 'mobile'}
            onClick={() => setDevice('mobile')}
          >
            <Smartphone className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Save Status + Export HTML/CSS */}
        <div className="flex items-center gap-2.5">
          <Badge variant="outline" className="gap-1.5">
            {saveStatus === 'saving' ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-[#E5142B]" aria-hidden="true" />
                Saving draft...
              </>
            ) : saveStatus === 'error' ? (
              <span className="text-[#E5142B]">Draft save failed</span>
            ) : isDirty ? (
              <>
                <Save className="h-3 w-3 text-[#E5142B]" aria-hidden="true" />
                Unsaved
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                Draft saved
              </>
            )}
          </Badge>

          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting || saveStatus === 'saving' || (!isDirty && saveStatus !== 'error')}
            onClick={() => void handleManualSave()}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Draft
          </Button>

          <Button
            type="button"
            variant="glass"
            size="sm"
            onClick={() => {
              setPreviewPageId(activePage.id);
              setPreviewWidth('full');
              setPreviewOpen(true);
            }}
          >
            <Eye className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            Full Preview
          </Button>

          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting}
            onClick={() => setAiModalOpen(true)}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            AI Generate
          </Button>

          <Button
            type="button"
            variant="gradient"
            size="sm"
            disabled={isDeleting}
            loading={exporting}
            onClick={() => void handleExportHtmlCss()}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Export HTML/CSS
          </Button>
        </div>
      </div>

      {/* 3-Pane Studio Layout */}
      <div className="grid gap-4 lg:h-[680px] lg:grid-cols-12">
        <div className="lg:col-span-3 lg:h-full lg:overflow-hidden">
          <ComponentLibrary onOpenPagesModal={() => setPagesOpen(true)} />
        </div>

        <div className="min-h-[480px] lg:col-span-6 lg:h-full lg:overflow-hidden">
          <BuilderCanvas projectSlug={project.slug} />
        </div>

        <div className="lg:col-span-3 lg:h-full lg:overflow-hidden">
          <PropertiesInspector
            onRegenerateSection={(block) => {
              setSectionRegenBlock(block);
              setSectionRegenPrompt('');
            }}
          />
        </div>
      </div>

      <PagesManagerModal open={pagesOpen} onOpenChange={setPagesOpen} />

      {/* Full-Page Responsive Preview Modal */}
      <Modal open={previewOpen} onOpenChange={setPreviewOpen}>
        <ModalContent className="flex h-[90vh] max-w-6xl flex-col gap-3 p-4">
          <ModalHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0 border-b border-border/70 pb-3">
            <div>
              <ModalTitle className="flex items-center gap-2 text-base">
                <Eye className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                Full-Page Preview — {project.name}
              </ModalTitle>
              <ModalDescription className="text-xs">
                Interactive live compiled HTML/CSS with responsive viewport &amp; multi-page
                navigation testing.
              </ModalDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {doc.pages.length > 1 ? (
                <select
                  aria-label="Preview page"
                  value={resolvedPreviewPageId}
                  onChange={(e) => setPreviewPageId(e.target.value)}
                  className="h-8 rounded-xl border border-border bg-background px-2.5 text-xs"
                >
                  {doc.pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.path})
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-background/50 p-0.5">
                {(
                  [
                    { key: 'full', label: 'Full', icon: Maximize2 },
                    { key: 'desktop', label: 'Desktop', icon: Monitor },
                    { key: 'tablet', label: 'Tablet', icon: Tablet },
                    { key: 'mobile', label: 'Mobile', icon: Smartphone },
                  ] as const
                ).map(({ key, label, icon: Icon }) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={previewWidth === key ? 'secondary' : 'ghost'}
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => setPreviewWidth(key)}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">{label}</span>
                  </Button>
                ))}
              </div>
            </div>
          </ModalHeader>
          <div className="flex flex-1 items-center justify-center overflow-auto rounded-2xl border border-border/70 bg-black/50 p-3">
            <iframe
              title="Full-Page Website Preview"
              sandbox="allow-scripts allow-forms allow-same-origin"
              srcDoc={previewSrcDoc}
              style={{
                width:
                  previewWidth === 'mobile'
                    ? '390px'
                    : previewWidth === 'tablet'
                      ? '768px'
                      : previewWidth === 'desktop'
                        ? '1200px'
                        : '100%',
                height: '100%',
              }}
              className="rounded-xl border border-border bg-white shadow-2xl transition-all duration-200"
            />
          </div>
        </ModalContent>
      </Modal>

      {/* Single Section AI Regeneration Modal */}
      <Modal
        open={Boolean(sectionRegenBlock)}
        onOpenChange={(open) => {
          if (!open) setSectionRegenBlock(null);
        }}
      >
        <ModalContent className="max-w-md">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Regenerate {sectionRegenBlock?.type} Section
            </ModalTitle>
            <ModalDescription>
              Tell AI how to rewrite or refine only this section without changing the rest of your
              website.
            </ModalDescription>
          </ModalHeader>
          <div className="space-y-2 py-2">
            <label
              className="block text-xs font-medium text-foreground"
              htmlFor="section-ai-prompt"
            >
              Section Instructions
            </label>
            <textarea
              id="section-ai-prompt"
              rows={3}
              value={sectionRegenPrompt}
              onChange={(e) => setSectionRegenPrompt(e.target.value)}
              placeholder="E.g. Make the copy sharper and emphasize cloud architecture, uptime metrics, and open-source delivery..."
              className="w-full rounded-[12px] border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#E5142B] focus:outline-none"
            />
          </div>
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={sectionRegenerating}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="button"
              variant="gradient"
              loading={sectionRegenerating}
              onClick={() => void handleRegenerateSelectedSection()}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Rewrite Section
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={aiModalOpen} onOpenChange={setAiModalOpen}>
        <ModalContent className="max-w-lg">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Generate Complete Multi-Section Website
            </ModalTitle>
            <ModalDescription>
              Describe your requirements for <strong>{project.name}</strong>. CloudNest will replace
              the current canvas with tailored sections, interactive filters, gallery lightbox, and
              working forms.
            </ModalDescription>
          </ModalHeader>
          <div className="space-y-2 py-2">
            <label
              className="block text-xs font-medium text-foreground"
              htmlFor="builder-ai-prompt"
            >
              Website Requirements &amp; Content Notes
            </label>
            <textarea
              id="builder-ai-prompt"
              rows={4}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="E.g. Cozy Mediterranean wood-fired bistro, categorized dinner menu, chef intro, opening hours, sample location, and table reservation requests..."
              className="w-full rounded-[12px] border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#E5142B] focus:outline-none"
            />
          </div>
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={aiGenerating}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="button"
              variant="gradient"
              loading={aiGenerating}
              onClick={() => void handleAiGenerateSite()}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Generate &amp; Export
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
