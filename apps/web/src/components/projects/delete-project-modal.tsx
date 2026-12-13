'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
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
import type { ProjectDoc } from '@/lib/schemas/firestore';

interface DeleteProjectModalProps {
  project: ProjectDoc | null;
  onOpenChange: (open: boolean) => void;
  onDeleted: (projectId: string) => void;
}

/** Destructive project deletion modal requiring exact project-name confirmation. */
export function DeleteProjectModal({ project, onOpenChange, onDeleted }: DeleteProjectModalProps) {
  const toast = useToast();
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmText('');
  }, [project]);

  if (!project) return null;

  const matches = confirmText.trim() === project.name;
  const isRetrying = project.status === 'deleting';

  const handleDelete = async () => {
    if (!matches) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE',
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? 'Failed to delete project.');
      }

      toast.success(`Deleted "${project.name}" and released /s/${project.slug}.`);
      onDeleted(project.id);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal open={Boolean(project)} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md border-red-500/30">
        <ModalHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <ModalTitle>
            {isRetrying ? `Retry deleting “${project.name}”?` : `Delete “${project.name}”?`}
          </ModalTitle>
          <ModalDescription>
            {isRetrying
              ? `A previous deletion attempt for /s/${project.slug} left cleanup pending. Confirm below to retry removing runtime data and finishing deletion.`
              : `This permanently removes the site, releases /s/${project.slug}, and deletes its deployment records.`}
          </ModalDescription>
        </ModalHeader>

        <Input
          label={`Type "${project.name}" to confirm`}
          placeholder={project.name}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
        />

        <ModalFooter>
          <ModalClose asChild>
            <Button type="button" variant="ghost" disabled={deleting}>
              Cancel
            </Button>
          </ModalClose>
          <Button
            type="button"
            variant="destructive"
            disabled={!matches}
            loading={deleting}
            onClick={() => void handleDelete()}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {isRetrying ? 'Retry Deletion' : 'Delete Project'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
