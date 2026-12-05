'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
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
import type { FileDoc } from '@/lib/schemas/firestore';

function starterContentForPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CloudNest Site</title>
    <style>
      body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #0B0B0E; color: #FFFFFF; display: grid; place-items: center; min-height: 100vh; }
      .card { padding: 32px; border-radius: 14px; border: 1px solid #2A2A30; background: #101014; text-align: center; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Hello from CloudNest</h1>
      <p>Edit this file in Monaco and press Ctrl+S to update the live preview.</p>
    </main>
  </body>
</html>
`;
  }
  if (lower.endsWith('.css')) {
    return `:root {\n  color-scheme: dark;\n}\n`;
  }
  if (lower.endsWith('.json')) {
    return `{\n  "name": "cloudnest-site"\n}\n`;
  }
  return '';
}

export function NewFileModal({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (result: { file: FileDoc; storageUsed: number; projectTotalBytes: number }) => void;
}) {
  const toast = useToast();
  const [path, setPath] = useState('index.html');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (open) setPath('index.html');
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: path.trim(),
          content: starterContentForPath(path.trim()),
        }),
      });
      const data = (await response.json()) as {
        file?: FileDoc;
        storageUsed?: number;
        projectTotalBytes?: number;
        error?: string;
      };
      if (!response.ok || !data.file) {
        throw new Error(data.error ?? 'Failed to create file.');
      }
      toast.success(`Created "${data.file.path}".`);
      onCreated({
        file: data.file,
        storageUsed: data.storageUsed ?? 0,
        projectTotalBytes: data.projectTotalBytes ?? 0,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not create file.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md">
        <ModalHeader>
          <ModalTitle>New File</ModalTitle>
          <ModalDescription>
            Create a file inside your project (use folders like <code>styles/main.css</code>).
          </ModalDescription>
        </ModalHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="Relative File Path"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="assets/styles.css"
            autoFocus
          />
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </ModalClose>
            <Button type="submit" variant="gradient" loading={creating} disabled={!path.trim()}>
              Create File
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}

export function RenameMoveFileModal({
  projectId,
  file,
  mode,
  onOpenChange,
  onUpdated,
}: {
  projectId: string;
  file: FileDoc | null;
  mode: 'rename' | 'move';
  onOpenChange: (open: boolean) => void;
  onUpdated: (oldId: string, updated: FileDoc) => void;
}) {
  const toast = useToast();
  const [nextPath, setNextPath] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNextPath(file?.path ?? '');
  }, [file]);

  if (!file) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/files/${file.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nextPath: nextPath.trim() }),
      });
      const data = (await response.json()) as { file?: FileDoc; error?: string };
      if (!response.ok || !data.file) {
        throw new Error(data.error ?? 'Failed to update file path.');
      }
      toast.success(`Updated path to "${data.file.path}".`);
      onUpdated(file.id, data.file);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to rename/move file.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={Boolean(file)} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md">
        <ModalHeader>
          <ModalTitle>{mode === 'rename' ? 'Rename File' : 'Move File'}</ModalTitle>
          <ModalDescription>
            {mode === 'rename'
              ? 'Update the filename or path in Firebase Storage.'
              : 'Enter the destination folder and filename (e.g. assets/logo.svg).'}
          </ModalDescription>
        </ModalHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="Target Path"
            value={nextPath}
            onChange={(e) => setNextPath(e.target.value)}
            autoFocus
          />
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="submit"
              variant="gradient"
              loading={saving}
              disabled={!nextPath.trim() || nextPath.trim() === file.path}
            >
              {mode === 'rename' ? 'Rename' : 'Move'}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}

export function DeleteFileModal({
  projectId,
  file,
  onOpenChange,
  onDeleted,
}: {
  projectId: string;
  file: FileDoc | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (fileId: string, totals: { storageUsed: number; projectTotalBytes: number }) => void;
}) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  if (!file) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/files/${file.id}`, {
        method: 'DELETE',
      });
      const data = (await response.json()) as {
        storageUsed?: number;
        projectTotalBytes?: number;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to delete file.');
      }
      toast.success(`Deleted "${file.path}".`);
      onDeleted(file.id, {
        storageUsed: data.storageUsed ?? 0,
        projectTotalBytes: data.projectTotalBytes ?? 0,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete file.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal open={Boolean(file)} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md border-red-500/30">
        <ModalHeader>
          <ModalTitle>Delete &ldquo;{file.path}&rdquo;?</ModalTitle>
          <ModalDescription>
            This permanently deletes the file from Firebase Storage.
          </ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </ModalClose>
          <Button
            type="button"
            variant="destructive"
            loading={deleting}
            onClick={() => void handleDelete()}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete File
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
