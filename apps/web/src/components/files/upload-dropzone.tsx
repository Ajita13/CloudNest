'use client';

import { useRef, useState } from 'react';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { FolderUp, HardDrive, UploadCloud } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import {
  MAX_DIRECT_MULTIPART_BYTES,
  MAX_FILE_SIZE_BYTES,
  MAX_ZIP_SIZE_BYTES,
} from '@/lib/files/validation';
import { getFirebaseClientStorage } from '@/lib/firebase/client';
import type { FileDoc } from '@/lib/schemas/firestore';
import { formatBytes } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';

interface UploadDropzoneProps {
  projectId: string;
  storageUsed: number;
  storageLimit: number;
  onUploaded: (result: {
    uploaded: FileDoc[];
    storageUsed: number;
    storageLimit: number;
    projectTotalBytes: number;
  }) => void;
}

interface PendingFile {
  file: File;
  relativePath: string;
}

async function traverseEntry(entry: FileSystemEntry, prefix = ''): Promise<PendingFile[]> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      (entry as FileSystemFileEntry).file(resolve, reject);
    });
    const relativePath = prefix ? `${prefix}/${file.name}` : file.name;
    return [{ file, relativePath }];
  }

  if (entry.isDirectory) {
    const dirReader = (entry as FileSystemDirectoryEntry).createReader();
    const collected: PendingFile[] = [];
    const readBatch = (): Promise<FileSystemEntry[]> =>
      new Promise((resolve, reject) => {
        dirReader.readEntries(resolve, reject);
      });

    let batch = await readBatch();
    while (batch.length > 0) {
      for (const child of batch) {
        const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
        const childItems = await traverseEntry(child, nextPrefix);
        collected.push(...childItems);
      }
      batch = await readBatch();
    }
    return collected;
  }

  return [];
}

export function UploadDropzone({
  projectId,
  storageUsed,
  storageLimit,
  onUploaded,
}: UploadDropzoneProps) {
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const quotaPct =
    storageLimit > 0 ? Math.min(100, Math.round((storageUsed / storageLimit) * 100)) : 0;

  const uploadViaDirectMultipart = (items: PendingFile[]) =>
    new Promise<{
      uploaded: FileDoc[];
      rejected: Array<{ path: string; reason: string }>;
      storageUsed: number;
      storageLimit: number;
      projectTotalBytes: number;
    }>((resolve, reject) => {
      const formData = new FormData();
      for (const item of items) {
        formData.append('files', item.file);
        formData.append('paths', item.relativePath);
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/projects/${projectId}/files/upload`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(95, Math.round((event.loaded / event.total) * 95));
          setProgress(pct);
        }
      };

      xhr.onload = () => {
        try {
          const payload = JSON.parse(xhr.responseText) as {
            uploaded?: FileDoc[];
            rejected?: Array<{ path: string; reason: string }>;
            storageUsed?: number;
            storageLimit?: number;
            projectTotalBytes?: number;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && payload.uploaded) {
            setProgress(100);
            resolve({
              uploaded: payload.uploaded,
              rejected: payload.rejected ?? [],
              storageUsed: payload.storageUsed ?? storageUsed,
              storageLimit: payload.storageLimit ?? storageLimit,
              projectTotalBytes: payload.projectTotalBytes ?? 0,
            });
          } else {
            reject(new Error(payload.error ?? `Upload failed (HTTP ${xhr.status})`));
          }
        } catch {
          reject(new Error('Invalid response from upload server.'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading files.'));
      xhr.send(formData);
    });

  const uploadViaStorageStaging = async (item: PendingFile) => {
    const storage = getFirebaseClientStorage();
    if (!storage || !user) {
      throw new Error('Files over 4 MB require Firebase Storage direct staging while signed in.');
    }

    const safeFileName =
      item.relativePath
        .split('/')
        .pop()
        ?.replace(/[^a-zA-Z0-9._-]/g, '_') || 'upload.bin';
    const objectPath = `users/${user.uid}/staging/${projectId}/${Date.now()}_${safeFileName}`;
    const objectRef = storageRef(storage, objectPath);

    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(objectRef, item.file);
      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0) {
            setProgress(
              Math.min(85, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 85)),
            );
          }
        },
        (err) => reject(err),
        () => {
          void getDownloadURL(objectRef)
            .catch(() => undefined)
            .finally(resolve);
        },
      );
    });

    setProgress(90);
    const res = await fetch(`/api/projects/${projectId}/files/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storageObjectPath: objectPath,
        fileName: item.relativePath,
      }),
    });
    const payload = (await res.json()) as {
      uploaded?: FileDoc[];
      rejected?: Array<{ path: string; reason: string }>;
      storageUsed?: number;
      storageLimit?: number;
      projectTotalBytes?: number;
      error?: string;
    };
    if (!res.ok || !payload.uploaded) {
      throw new Error(payload.error ?? `Staged validation failed (HTTP ${res.status})`);
    }
    setProgress(100);
    return {
      uploaded: payload.uploaded,
      rejected: payload.rejected ?? [],
      storageUsed: payload.storageUsed ?? storageUsed,
      storageLimit: payload.storageLimit ?? storageLimit,
      projectTotalBytes: payload.projectTotalBytes ?? 0,
    };
  };

  const uploadBatch = async (items: PendingFile[]) => {
    if (items.length === 0) return;

    for (const item of items) {
      const isZip = item.file.name.toLowerCase().endsWith('.zip');
      const limit = isZip ? MAX_ZIP_SIZE_BYTES : MAX_FILE_SIZE_BYTES;
      if (item.file.size > limit) {
        toast.error(
          isZip
            ? `"${item.file.name}" exceeds the 50 MB ZIP upload limit.`
            : `"${item.file.name}" exceeds the 25 MB per-file limit.`,
        );
        return;
      }
    }

    setUploading(true);
    setProgress(5);

    try {
      const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
      const safeDirectCeiling = MAX_DIRECT_MULTIPART_BYTES - 256 * 1024;

      let aggregateUploaded: FileDoc[] = [];
      let aggregateRejected: Array<{ path: string; reason: string }> = [];
      let latestTotals = { storageUsed, storageLimit, projectTotalBytes: 0 };

      if (totalBytes <= safeDirectCeiling) {
        const res = await uploadViaDirectMultipart(items);
        aggregateUploaded = res.uploaded;
        aggregateRejected = res.rejected;
        latestTotals = {
          storageUsed: res.storageUsed,
          storageLimit: res.storageLimit,
          projectTotalBytes: res.projectTotalBytes,
        };
      } else {
        // Chunk small items under 3.75 MB or stage large files/ZIPs directly to Firebase Storage
        for (const item of items) {
          const res =
            item.file.size <= safeDirectCeiling
              ? await uploadViaDirectMultipart([item])
              : await uploadViaStorageStaging(item);
          aggregateUploaded.push(...res.uploaded);
          aggregateRejected.push(...res.rejected);
          latestTotals = {
            storageUsed: res.storageUsed,
            storageLimit: res.storageLimit,
            projectTotalBytes: res.projectTotalBytes,
          };
        }
      }

      toast.success(`Uploaded ${aggregateUploaded.length} file(s).`);
      if (aggregateRejected.length > 0) {
        toast.warning(
          `Skipped ${aggregateRejected.length} blocked/invalid file(s): ${aggregateRejected[0]?.reason}`,
        );
      }

      onUploaded({
        uploaded: aggregateUploaded,
        storageUsed: latestTotals.storageUsed,
        storageLimit: latestTotals.storageLimit,
        projectTotalBytes: latestTotals.projectTotalBytes,
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Upload failed.';
      const friendlyMessage =
        /bucket.*does not exist|storage\/bucket-not-found|storage\/unauthorized|404/i.test(
          rawMessage,
        )
          ? 'Large-file Firebase Storage staging is unavailable without a Storage bucket. Upload files up to 3.75 MB (max 700 KB per file) directly instead.'
          : rawMessage;
      toast.error(friendlyMessage);
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 500);
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);

    const items = event.dataTransfer.items;
    if (items && items.length > 0) {
      const entries: FileSystemEntry[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const entry = items[i]?.webkitGetAsEntry?.();
        if (entry) entries.push(entry);
      }

      if (entries.length > 0) {
        const nested = await Promise.all(entries.map((entry) => traverseEntry(entry)));
        await uploadBatch(nested.flat());
        return;
      }
    }

    const files = Array.from(event.dataTransfer.files);
    await uploadBatch(
      files.map((file) => ({
        file,
        relativePath: file.webkitRelativePath || file.name,
      })),
    );
  };

  const handleInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const pending: PendingFile[] = Array.from(fileList).map((file) => ({
      file,
      relativePath: file.webkitRelativePath || file.name,
    }));
    event.target.value = '';
    await uploadBatch(pending);
  };

  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HardDrive className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          <span>
            Storage: <strong className="text-foreground">{formatBytes(storageUsed)}</strong> /{' '}
            {formatBytes(storageLimit)}
          </span>
          <Badge variant={quotaPct >= 90 ? 'warning' : 'outline'}>{quotaPct}%</Badge>
        </div>

        <div className="h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-secondary">
          <div
            className="brand-gradient h-full rounded-full transition-all"
            style={{ width: `${Math.max(2, quotaPct)}%` }}
          />
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        className={cn(
          'flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-4 py-6 text-center transition-all',
          dragging
            ? 'border-[#E5142B] bg-[#E5142B]/10 shadow-glow-sm'
            : 'border-border bg-background/60 hover:border-[#E5142B]/50',
        )}
      >
        <UploadCloud className="mb-2 h-7 w-7 text-[#E5142B]" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">
          Drag &amp; drop files, folders, or a <code>.zip</code> bundle
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          ZIP archives require root <code>index.html</code> • Direct upload ≤ 4 MB; large files (≤
          25 MB) &amp; ZIPs (≤ 50 MB) upload via Firebase Storage
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="gradient"
            size="sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Select Files / ZIP
          </Button>
          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={uploading}
            onClick={() => folderInputRef.current?.click()}
          >
            <FolderUp className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Folder
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => void handleInputChange(e)}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-expect-error webkitdirectory is supported by Chromium/Firefox/Safari for folder uploads
          webkitdirectory=""
          directory=""
          className="hidden"
          onChange={(e) => void handleInputChange(e)}
        />

        {uploading || progress > 0 ? (
          <div className="mt-4 w-full max-w-md space-y-1.5" role="status" aria-live="polite">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Uploading to Firebase Storage...</span>
              <span className="font-mono">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="brand-gradient h-full rounded-full transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
