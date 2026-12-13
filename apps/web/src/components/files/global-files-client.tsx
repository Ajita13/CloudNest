'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  ExternalLink,
  FileCode2,
  Files,
  FolderPlus,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { isImageFilePath } from '@/lib/files/validation';
import type { GlobalUserFileItem } from '@/lib/firebase/files';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { formatBytes, formatRelativeTime } from '@/lib/utils/format';
import { DeleteFileModal } from './file-action-modals';
import { UploadDropzone } from './upload-dropzone';

const FILES_PAGE_SIZE = 12;

export function GlobalFilesClient() {
  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [files, setFiles] = useState<GlobalUserFileItem[]>([]);
  const [storageUsed, setStorageUsed] = useState(0);
  const [storageLimit, setStorageLimit] = useState(500 * 1024 * 1024);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [uploadProjectId, setUploadProjectId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'size'>('updated');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingFile, setDeletingFile] = useState<GlobalUserFileItem | null>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/files', { cache: 'no-store' });
      const data = (await res.json()) as {
        projects?: ProjectDoc[];
        files?: GlobalUserFileItem[];
        storageUsed?: number;
        storageLimit?: number;
        error?: string;
      };
      if (!res.ok || !data.files || !data.projects) {
        throw new Error(data.error ?? `Failed to load files (${res.status})`);
      }
      setProjects(data.projects);
      setFiles(data.files);
      setStorageUsed(data.storageUsed ?? 0);
      setStorageLimit(data.storageLimit ?? 500 * 1024 * 1024);
      setUploadProjectId((prev) => prev || data.projects?.[0]?.id || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace files.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((item) => {
        if (selectedProjectId !== 'all' && item.projectId !== selectedProjectId) return false;
        if (!q) return true;
        return (
          item.path.toLowerCase().includes(q) ||
          item.projectName.toLowerCase().includes(q) ||
          item.contentType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.path.localeCompare(b.path);
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [files, selectedProjectId, search, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedProjectId, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredFiles.length / FILES_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedFiles = filteredFiles.slice(
    (currentPage - 1) * FILES_PAGE_SIZE,
    currentPage * FILES_PAGE_SIZE,
  );

  return (
    <div className="min-w-0 space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Files &amp; Storage
            </h1>
            <Badge variant="outline">{files.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect, upload, preview, download, and manage static assets stored in Firebase Storage.
          </p>
        </div>

        <Button
          type="button"
          variant="glass"
          size="sm"
          onClick={() => void loadFiles()}
          disabled={loading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {loading ? (
        <PageSkeleton cards={3} label="Loading stored files" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadFiles()} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={Files}
          title="No projects created yet"
          description="Create a project first, then upload static files, folders, or ZIP archives into Firebase Storage."
          action={
            <Button asChild variant="gradient">
              <Link href="/dashboard/projects?action=new">
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                Create Project
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="global-upload-project"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Upload Destination Project
              </label>
              <select
                id="global-upload-project"
                value={uploadProjectId}
                onChange={(e) => setUploadProjectId(e.target.value)}
                className="h-9 w-full max-w-full rounded-[10px] border border-input bg-card px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B] sm:w-auto"
              >
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name} (/s/{proj.slug})
                  </option>
                ))}
              </select>
            </div>

            {uploadProjectId ? (
              <UploadDropzone
                projectId={uploadProjectId}
                storageUsed={storageUsed}
                storageLimit={storageLimit}
                onUploaded={() => void loadFiles()}
              />
            ) : null}
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">All Stored Files</CardTitle>
                <CardDescription>
                  {formatBytes(storageUsed)} of {formatBytes(storageLimit)} used across{' '}
                  {projects.length} project(s)
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-56">
                  <Input
                    placeholder="Filter by file or project..."
                    leftIcon={<Search className="h-3.5 w-3.5" />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search stored files"
                  />
                </div>
                <select
                  aria-label="Filter files by project"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="h-10 rounded-[10px] border border-input bg-card px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
                >
                  <option value="all">All Projects</option>
                  {projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort stored files"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'size')}
                  className="h-10 rounded-[10px] border border-input bg-card px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
                >
                  <option value="updated">Recently Updated</option>
                  <option value="name">Path (A-Z)</option>
                  <option value="size">Largest First</option>
                </select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredFiles.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    icon={Files}
                    title={files.length === 0 ? 'No files uploaded yet' : 'No matching files'}
                    description={
                      files.length === 0
                        ? 'Drop HTML, CSS, JS, images, or a static site ZIP archive above to store your files.'
                        : 'Try clearing the search query or selecting All Projects.'
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="divide-y divide-border md:hidden">
                    {paginatedFiles.map((file) => {
                      const isImg = isImageFilePath(file.path);
                      return (
                        <div
                          key={`m_${file.projectId}_${file.id}`}
                          className="space-y-2 p-4 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              {isImg ? (
                                <ImageIcon
                                  className="h-4 w-4 shrink-0 text-[#E5142B]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <FileCode2
                                  className="h-4 w-4 shrink-0 text-[#E5142B]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate font-mono font-medium text-foreground">
                                {file.path}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-muted-foreground">
                              {formatBytes(file.sizeBytes)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <Link
                              href={`/dashboard/projects/${file.projectId}?tab=files`}
                              className="font-medium text-[#E5142B] hover:underline"
                            >
                              {file.projectName}
                            </Link>
                            <span>{formatRelativeTime(file.updatedAt)}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 pt-1">
                            <Button asChild variant="glass" size="sm" className="h-7 px-2 text-xs">
                              <a
                                href={`/api/projects/${file.projectId}/files/preview/${file.path}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                Preview
                              </a>
                            </Button>
                            <Button asChild variant="glass" size="sm" className="h-7 px-2 text-xs">
                              <a
                                href={`/api/projects/${file.projectId}/files/${file.id}?download=1`}
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Download
                              </a>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs text-[#E5142B]"
                              aria-label={`Delete ${file.path}`}
                              onClick={() => setDeletingFile(file)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-background/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3 font-semibold">File Path</th>
                          <th className="px-4 py-3 font-semibold">Project</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Size</th>
                          <th className="px-4 py-3 font-semibold">Updated</th>
                          <th className="px-4 py-3 text-right font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginatedFiles.map((file) => {
                          const isImg = isImageFilePath(file.path);
                          return (
                            <tr
                              key={`${file.projectId}_${file.id}`}
                              className="hover:bg-secondary/40"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  {isImg ? (
                                    <ImageIcon
                                      className="h-4 w-4 shrink-0 text-[#E5142B]"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <FileCode2
                                      className="h-4 w-4 shrink-0 text-[#E5142B]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="font-mono font-medium text-foreground">
                                    {file.path}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <Link
                                  href={`/dashboard/projects/${file.projectId}?tab=files`}
                                  className="font-medium text-[#E5142B] hover:underline"
                                >
                                  {file.projectName}
                                </Link>
                              </td>
                              <td className="px-4 py-3 font-mono text-muted-foreground">
                                {file.contentType.split(';')[0]}
                              </td>
                              <td className="px-4 py-3 font-mono text-foreground">
                                {formatBytes(file.sizeBytes)}
                              </td>
                              <td className="px-4 py-3 text-muted-foreground">
                                {formatRelativeTime(file.updatedAt)}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    asChild
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                  >
                                    <a
                                      href={`/api/projects/${file.projectId}/files/preview/${file.path}`}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                      Preview
                                    </a>
                                  </Button>
                                  <Button
                                    asChild
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                  >
                                    <a
                                      href={`/api/projects/${file.projectId}/files/${file.id}?download=1`}
                                    >
                                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                      Download
                                    </a>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-[#E5142B] hover:text-[#C20F23]"
                                    aria-label={`Delete ${file.path}`}
                                    onClick={() => setDeletingFile(file)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="border-t border-border/60 p-3">
                    <PaginationControls
                      page={currentPage}
                      pageSize={FILES_PAGE_SIZE}
                      totalItems={filteredFiles.length}
                      onPageChange={setPage}
                      itemLabel="files"
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <DeleteFileModal
        projectId={deletingFile?.projectId ?? ''}
        file={deletingFile}
        onOpenChange={(open) => {
          if (!open) setDeletingFile(null);
        }}
        onDeleted={(deletedId, totals) => {
          setFiles((prev) =>
            prev.filter(
              (item) => !(item.id === deletedId && item.projectId === deletingFile?.projectId),
            ),
          );
          setStorageUsed(totals.storageUsed);
          setDeletingFile(null);
        }}
      />
    </div>
  );
}
