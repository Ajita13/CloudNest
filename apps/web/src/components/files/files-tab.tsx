'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, FolderOpen, RefreshCw, Search } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import type { FileDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { CodeEditorPane, type OpenEditorTab } from './code-editor-pane';
import { DeleteFileModal, NewFileModal, RenameMoveFileModal } from './file-action-modals';
import { FileTree } from './file-tree';
import { UploadDropzone } from './upload-dropzone';

interface FilesTabProps {
  projectId: string;
}

export function FilesTab({ projectId }: FilesTabProps) {
  const toast = useToast();
  const [files, setFiles] = useState<FileDoc[]>([]);
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageLimit, setStorageLimit] = useState(500 * 1024 * 1024);
  const [projectTotalBytes, setProjectTotalBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tabs, setTabs] = useState<OpenEditorTab[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [savingFileId, setSavingFileId] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(1);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [renameMoveState, setRenameMoveState] = useState<{
    file: FileDoc;
    mode: 'rename' | 'move';
  } | null>(null);
  const [deletingFile, setDeletingFile] = useState<FileDoc | null>(null);
  const [treeQuery, setTreeQuery] = useState('');
  const [treeSort, setTreeSort] = useState<'name' | 'size' | 'updated'>('name');

  const visibleFiles = useMemo(() => {
    const q = treeQuery.trim().toLowerCase();
    return [...files]
      .filter((f) => (!q ? true : f.path.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (treeSort === 'size') return b.sizeBytes - a.sizeBytes;
        if (treeSort === 'updated') return b.updatedAt.localeCompare(a.updatedAt);
        return a.path.localeCompare(b.path);
      });
  }, [files, treeQuery, treeSort]);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/files`, { cache: 'no-store' });
      const data = (await response.json()) as {
        files?: FileDoc[];
        storageUsed?: number;
        storageLimit?: number;
        projectTotalBytes?: number;
        error?: string;
      };
      if (!response.ok || !data.files) {
        throw new Error(data.error ?? `Failed to load files (${response.status})`);
      }
      setFiles(data.files);
      setStorageUsed(data.storageUsed ?? 0);
      setStorageLimit(data.storageLimit ?? 500 * 1024 * 1024);
      setProjectTotalBytes(data.projectTotalBytes ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load files.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const openFile = async (file: FileDoc) => {
    setActiveFileId(file.id);
    const existing = tabs.find((t) => t.file.id === file.id);
    if (existing) return;

    setTabs((prev) => [
      ...prev,
      { file, loading: true, textContent: null, savedContent: null, dataUrl: null },
    ]);

    try {
      const response = await fetch(`/api/projects/${projectId}/files/${file.id}`, {
        cache: 'no-store',
      });
      const data = (await response.json()) as {
        file?: FileDoc;
        textContent?: string | null;
        dataUrl?: string | null;
        error?: string;
      };
      if (!response.ok || !data.file) {
        throw new Error(data.error ?? 'Failed to open file.');
      }

      setTabs((prev) =>
        prev.map((tab) =>
          tab.file.id === file.id
            ? {
                file: data.file!,
                loading: false,
                textContent: data.textContent ?? null,
                savedContent: data.textContent ?? null,
                dataUrl: data.dataUrl ?? null,
              }
            : tab,
        ),
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to read file.');
      setTabs((prev) => prev.filter((t) => t.file.id !== file.id));
    }
  };

  const handleSaveFile = async (fileId: string) => {
    const tab = tabs.find((t) => t.file.id === fileId);
    if (!tab || tab.textContent === null) return;

    setSavingFileId(fileId);
    try {
      const response = await fetch(`/api/projects/${projectId}/files/${fileId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: tab.textContent }),
      });
      const data = (await response.json()) as {
        file?: FileDoc;
        storageUsed?: number;
        projectTotalBytes?: number;
        error?: string;
      };
      if (!response.ok || !data.file) {
        throw new Error(data.error ?? 'Failed to save file.');
      }

      setFiles((prev) => prev.map((f) => (f.id === data.file!.id ? data.file! : f)));
      setStorageUsed(data.storageUsed ?? storageUsed);
      setProjectTotalBytes(data.projectTotalBytes ?? projectTotalBytes);
      setTabs((prev) =>
        prev.map((t) =>
          t.file.id === fileId ? { ...t, file: data.file!, savedContent: tab.textContent } : t,
        ),
      );
      setPreviewNonce((n) => n + 1);
      toast.success(`Saved "${data.file.path}"`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save file.');
    } finally {
      setSavingFileId(null);
    }
  };

  if (loading) {
    return <PageSkeleton cards={2} label="Loading project files" />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadFiles()} />;
  }

  return (
    <div className="space-y-5">
      <UploadDropzone
        projectId={projectId}
        storageUsed={storageUsed}
        storageLimit={storageLimit}
        onUploaded={(result) => {
          setStorageUsed(result.storageUsed);
          setStorageLimit(result.storageLimit);
          setProjectTotalBytes(result.projectTotalBytes);
          setPreviewNonce((n) => n + 1);
          void loadFiles();
        }}
      />

      {files.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No files in this project yet"
          description="Drop your static site files or a .zip archive above, or create a starter index.html file to edit in Monaco."
          action={
            <Button type="button" variant="gradient" onClick={() => setNewFileOpen(true)}>
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Create index.html
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* File Tree Explorer */}
          <Card className="flex flex-col lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-sm">Files ({files.length})</CardTitle>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Bundle size: {formatBytes(projectTotalBytes)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setNewFileOpen(true)}
                  title="New file"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                  New
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => void loadFiles()}
                  aria-label="Refresh files"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="max-h-[480px] flex-1 space-y-2.5 overflow-y-auto px-3 pb-4">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={treeQuery}
                    onChange={(e) => setTreeQuery(e.target.value)}
                    placeholder="Filter files..."
                    className="h-8 pl-8 text-xs"
                    aria-label="Filter project files"
                  />
                </div>
                <select
                  aria-label="Sort project files"
                  value={treeSort}
                  onChange={(e) => setTreeSort(e.target.value as 'name' | 'size' | 'updated')}
                  className="h-8 rounded-lg border border-input bg-card px-2 text-[11px] text-foreground"
                >
                  <option value="name">A-Z</option>
                  <option value="size">Size</option>
                  <option value="updated">Recent</option>
                </select>
              </div>
              <FileTree
                projectId={projectId}
                files={visibleFiles}
                activeFileId={activeFileId}
                onSelectFile={(file) => void openFile(file)}
                onRenameFile={(file) => setRenameMoveState({ file, mode: 'rename' })}
                onMoveFile={(file) => setRenameMoveState({ file, mode: 'move' })}
                onDeleteFile={setDeletingFile}
              />
            </CardContent>
          </Card>

          {/* Monaco Editor + Image + Live Preview Split */}
          <div className="lg:col-span-8">
            <CodeEditorPane
              projectId={projectId}
              tabs={tabs}
              activeFileId={activeFileId}
              savingFileId={savingFileId}
              previewNonce={previewNonce}
              onSelectTab={setActiveFileId}
              onCloseTab={(id) => {
                setTabs((prev) => {
                  const next = prev.filter((t) => t.file.id !== id);
                  if (activeFileId === id) {
                    setActiveFileId(next[next.length - 1]?.file.id ?? null);
                  }
                  return next;
                });
              }}
              onChangeContent={(id, nextContent) => {
                setTabs((prev) =>
                  prev.map((t) => (t.file.id === id ? { ...t, textContent: nextContent } : t)),
                );
              }}
              onSaveFile={(id) => void handleSaveFile(id)}
              onRefreshPreview={() => setPreviewNonce((n) => n + 1)}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Firebase Storage prefix: <code>users/&lt;uid&gt;/projects/{projectId}/</code>
        </span>
        <Badge variant="outline">Ctrl+S to save</Badge>
      </div>

      <NewFileModal
        projectId={projectId}
        open={newFileOpen}
        onOpenChange={setNewFileOpen}
        onCreated={(res) => {
          setFiles((prev) => [...prev, res.file].sort((a, b) => a.path.localeCompare(b.path)));
          setStorageUsed(res.storageUsed);
          setProjectTotalBytes(res.projectTotalBytes);
          setPreviewNonce((n) => n + 1);
          void openFile(res.file);
        }}
      />

      <RenameMoveFileModal
        projectId={projectId}
        file={renameMoveState?.file ?? null}
        mode={renameMoveState?.mode ?? 'rename'}
        onOpenChange={(open) => {
          if (!open) setRenameMoveState(null);
        }}
        onUpdated={(oldId, updated) => {
          setFiles((prev) =>
            prev
              .map((f) => (f.id === oldId ? updated : f))
              .sort((a, b) => a.path.localeCompare(b.path)),
          );
          setTabs((prev) => prev.map((t) => (t.file.id === oldId ? { ...t, file: updated } : t)));
          if (activeFileId === oldId) setActiveFileId(updated.id);
          setPreviewNonce((n) => n + 1);
        }}
      />

      <DeleteFileModal
        projectId={projectId}
        file={deletingFile}
        onOpenChange={(open) => {
          if (!open) setDeletingFile(null);
        }}
        onDeleted={(deletedId, totals) => {
          setFiles((prev) => prev.filter((f) => f.id !== deletedId));
          setTabs((prev) => {
            const next = prev.filter((t) => t.file.id !== deletedId);
            if (activeFileId === deletedId) {
              setActiveFileId(next[next.length - 1]?.file.id ?? null);
            }
            return next;
          });
          setStorageUsed(totals.storageUsed);
          setProjectTotalBytes(totals.projectTotalBytes);
          setPreviewNonce((n) => n + 1);
        }}
      />
    </div>
  );
}
