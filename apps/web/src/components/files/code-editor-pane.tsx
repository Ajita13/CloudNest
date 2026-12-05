'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import {
  Columns2,
  Download,
  Eye,
  FileCode2,
  Image as ImageIcon,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getMonacoLanguage } from '@/lib/files/validation';
import type { FileDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <Skeleton className="h-[420px] w-full rounded-none" />,
});

export interface OpenEditorTab {
  file: FileDoc;
  loading: boolean;
  textContent: string | null;
  savedContent: string | null;
  dataUrl: string | null;
}

interface CodeEditorPaneProps {
  projectId: string;
  tabs: OpenEditorTab[];
  activeFileId: string | null;
  savingFileId: string | null;
  previewNonce: number;
  onSelectTab: (fileId: string) => void;
  onCloseTab: (fileId: string) => void;
  onChangeContent: (fileId: string, nextContent: string) => void;
  onSaveFile: (fileId: string) => void;
  onRefreshPreview: () => void;
}

export function CodeEditorPane({
  projectId,
  tabs,
  activeFileId,
  savingFileId,
  previewNonce,
  onSelectTab,
  onCloseTab,
  onChangeContent,
  onSaveFile,
  onRefreshPreview,
}: CodeEditorPaneProps) {
  const { resolvedTheme } = useTheme();
  const [viewMode, setViewMode] = useState<'editor' | 'split' | 'preview'>('split');

  const activeTab = tabs.find((t) => t.file.id === activeFileId) ?? null;
  const isDirty =
    activeTab !== null &&
    activeTab.textContent !== null &&
    activeTab.textContent !== activeTab.savedContent;

  const saveHandlerRef = useRef<() => void>(() => {});
  saveHandlerRef.current = () => {
    if (activeTab && activeTab.textContent !== null) {
      onSaveFile(activeTab.file.id);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        if (!activeTab || activeTab.textContent === null) return;
        event.preventDefault();
        saveHandlerRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab]);

  const previewTarget = activeTab?.file.path.toLowerCase().endsWith('.html')
    ? activeTab.file.path
    : 'index.html';
  const previewSrc = `/api/projects/${projectId}/files/preview/${previewTarget}?v=${previewNonce}`;

  return (
    <div className="glass-card flex min-h-[520px] flex-col overflow-hidden rounded-2xl">
      {/* Tabs + Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-background/50 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {tabs.length === 0 ? (
            <span className="px-2 py-1 text-xs text-muted-foreground">
              Select a file from the explorer to edit or preview
            </span>
          ) : (
            tabs.map((tab) => {
              const active = tab.file.id === activeFileId;
              const dirty = tab.textContent !== null && tab.textContent !== tab.savedContent;
              const name = tab.file.path.split('/').pop() ?? tab.file.path;

              return (
                <div
                  key={tab.file.id}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-xs transition-colors',
                    active
                      ? 'border-[#E5142B]/50 bg-[#E5142B]/15 text-foreground'
                      : 'border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(tab.file.id)}
                    className="inline-flex items-center gap-1.5 font-medium"
                    title={tab.file.path}
                  >
                    <span>{name}</span>
                    {dirty ? (
                      <span
                        aria-label="Unsaved changes"
                        className="h-2 w-2 rounded-full bg-[#E5142B]"
                      />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${tab.file.path}`}
                    onClick={() => onCloseTab(tab.file.id)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {activeTab && activeTab.textContent !== null ? (
            <Button
              type="button"
              variant={isDirty ? 'gradient' : 'glass'}
              size="sm"
              loading={savingFileId === activeTab.file.id}
              disabled={!isDirty}
              onClick={() => onSaveFile(activeTab.file.id)}
              title="Save file (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </Button>
          ) : null}

          <div className="flex items-center rounded-xl border border-border/70 bg-background/40 p-0.5">
            <Button
              type="button"
              variant={viewMode === 'editor' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 rounded-lg px-2 text-xs"
              onClick={() => setViewMode('editor')}
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Code</span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'split' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 rounded-lg px-2 text-xs"
              onClick={() => setViewMode('split')}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Split</span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'preview' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 rounded-lg px-2 text-xs"
              onClick={() => setViewMode('preview')}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Preview</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Editor + Preview Body */}
      <div className={cn('grid flex-1', viewMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1')}>
        {viewMode !== 'preview' ? (
          <div className="flex min-h-[440px] flex-col border-b border-border/60 lg:border-b-0 lg:border-r">
            {!activeTab ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <FileCode2 className="mb-3 h-8 w-8 text-[#E5142B]" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">No file open</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Click any code or image file in the tree to inspect, edit with Monaco, and press{' '}
                  <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                    Ctrl+S
                  </kbd>{' '}
                  to save.
                </p>
              </div>
            ) : activeTab.loading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-[360px] w-full" />
              </div>
            ) : activeTab.textContent !== null ? (
              <div className="flex-1">
                <MonacoEditor
                  height="460px"
                  language={getMonacoLanguage(activeTab.file.path)}
                  theme={resolvedTheme === 'light' ? 'light' : 'vs-dark'}
                  value={activeTab.textContent}
                  onChange={(value) => onChangeContent(activeTab.file.id, value ?? '')}
                  onMount={(editor, monaco) => {
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                      saveHandlerRef.current();
                    });
                  }}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    tabSize: 2,
                    wordWrap: 'on',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                  }}
                />
              </div>
            ) : activeTab.dataUrl ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
                <div className="flex max-h-72 max-w-full items-center justify-center overflow-hidden rounded-[14px] border border-border bg-[#08080A] p-4">
                  <img
                    src={activeTab.dataUrl}
                    alt={activeTab.file.path}
                    className="max-h-64 max-w-full rounded-lg object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <ImageIcon className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                  <span className="font-mono text-foreground">{activeTab.file.path}</span>
                  <Badge variant="outline">{formatBytes(activeTab.file.sizeBytes)}</Badge>
                  <Button asChild variant="glass" size="sm">
                    <a href={`/api/projects/${projectId}/files/${activeTab.file.id}?download=1`}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </a>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-sm font-medium text-foreground">{activeTab.file.path}</p>
                <p className="text-xs text-muted-foreground">
                  Binary asset ({activeTab.file.contentType} &bull;{' '}
                  {formatBytes(activeTab.file.sizeBytes)})
                </p>
                <Button asChild variant="glass" size="sm">
                  <a href={`/api/projects/${projectId}/files/${activeTab.file.id}?download=1`}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download File
                  </a>
                </Button>
              </div>
            )}
          </div>
        ) : null}

        {viewMode !== 'editor' ? (
          <div className="flex min-h-[440px] flex-col bg-background/30">
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-2 text-xs">
              <span className="truncate font-mono text-muted-foreground">
                Live Preview: {previewTarget}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={onRefreshPreview}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Reload
              </Button>
            </div>
            <iframe
              key={previewSrc}
              src={previewSrc}
              title="Live file preview"
              sandbox="allow-scripts allow-same-origin"
              className="h-[430px] w-full flex-1 bg-white dark:bg-[#0B0B0E]"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
