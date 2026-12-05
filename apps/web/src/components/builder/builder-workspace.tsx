'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  FileText,
  Loader2,
  Monitor,
  Redo2,
  Save,
  Smartphone,
  Tablet,
  Undo2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { builderDocumentSchema } from '@/lib/builder/types';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { useBuilderStore } from '@/store/use-builder-store';
import { BuilderCanvas } from './builder-canvas';
import { ComponentLibrary } from './component-library';
import { PagesManagerModal } from './pages-manager-modal';
import { PropertiesInspector } from './properties-inspector';

interface BuilderWorkspaceProps {
  project: ProjectDoc;
  onExported?: () => void;
}

export function BuilderWorkspace({ project, onExported }: BuilderWorkspaceProps) {
  const toast = useToast();
  const [pagesOpen, setPagesOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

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
  const setSaveStatus = useBuilderStore((s) => s.setSaveStatus);
  const markSaved = useBuilderStore((s) => s.markSaved);

  useEffect(() => {
    const parsed = project.builderState
      ? builderDocumentSchema.safeParse(project.builderState)
      : null;
    initDocument(project.id, project.name, parsed?.success ? parsed.data : null);
  }, [project.id, project.name, project.builderState, initDocument]);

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

  // Debounced auto-save draft to Firestore
  useEffect(() => {
    if (!isDirty) return;

    const timer = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        const res = await fetch(`/api/projects/${project.id}/builder`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(doc),
        });
        if (!res.ok) throw new Error('Save failed');
        markSaved();
      } catch {
        setSaveStatus('error');
      }
    }, 1400);

    return () => clearTimeout(timer);
  }, [isDirty, doc, project.id, setSaveStatus, markSaved]);

  const handleExportHtmlCss = async () => {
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

      markSaved();
      toast.success(`Exported ${data.exportedFiles.length} clean HTML/CSS file(s) to Storage!`);
      onExported?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const activePage = doc.pages.find((p) => p.id === activePageId) ?? doc.pages[0]!;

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
            variant="gradient"
            size="sm"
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
          <PropertiesInspector />
        </div>
      </div>

      <PagesManagerModal open={pagesOpen} onOpenChange={setPagesOpen} />
    </div>
  );
}
