'use client';

import { useEffect, useState } from 'react';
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

interface RenameProjectModalProps {
  project: ProjectDoc | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: (project: ProjectDoc) => void;
}

export function RenameProjectModal({ project, onOpenChange, onUpdated }: RenameProjectModalProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(project?.name ?? '');
  }, [project]);

  if (!project) return null;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = (await response.json()) as { project?: ProjectDoc; error?: string };
      if (!response.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to rename project.');
      }

      toast.success(`Renamed project to "${data.project.name}".`);
      onUpdated(data.project);
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to rename project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={Boolean(project)} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-md">
        <ModalHeader>
          <ModalTitle>Rename Project</ModalTitle>
          <ModalDescription>
            Update the display name for <code>/s/{project.slug}</code>.
          </ModalDescription>
        </ModalHeader>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <Input
            label="Project Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />

          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={saving}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="submit"
              variant="gradient"
              disabled={name.trim().length < 2}
              loading={saving}
            >
              Save Name
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
