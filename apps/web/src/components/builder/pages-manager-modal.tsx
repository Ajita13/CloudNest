'use client';

import { useState } from 'react';
import { FilePlus2, Trash2 } from 'lucide-react';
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
import { useBuilderStore } from '@/store/use-builder-store';

export function PagesManagerModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const toast = useToast();
  const pages = useBuilderStore((s) => s.document.pages);
  const activePageId = useBuilderStore((s) => s.activePageId);
  const selectPage = useBuilderStore((s) => s.selectPage);
  const addPage = useBuilderStore((s) => s.addPage);
  const updatePageMeta = useBuilderStore((s) => s.updatePageMeta);
  const deletePage = useBuilderStore((s) => s.deletePage);

  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const rawPath =
      newPath.trim() ||
      `/${newName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}`;
    if (pages.some((p) => p.path === rawPath)) {
      toast.error(`A page at "${rawPath}" already exists.`);
      return;
    }
    addPage(newName.trim(), rawPath);
    setNewName('');
    setNewPath('');
    toast.success(`Added page "${newName.trim()}".`);
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-lg">
        <ModalHeader>
          <ModalTitle>Pages &amp; Routing</ModalTitle>
          <ModalDescription>
            Manage multiple pages in your site. Each page exports as its own SEO-ready HTML file.
          </ModalDescription>
        </ModalHeader>

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {pages.map((page) => (
            <div
              key={page.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/40 p-3"
            >
              <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <Input
                  aria-label={`Page name for ${page.path}`}
                  value={page.name}
                  onChange={(e) => updatePageMeta(page.id, { name: e.target.value })}
                  className="h-8 text-xs"
                />
                <Input
                  aria-label={`Route path for ${page.name}`}
                  value={page.path}
                  disabled={page.path === '/'}
                  onChange={(e) =>
                    updatePageMeta(page.id, {
                      path: e.target.value.startsWith('/') ? e.target.value : `/${e.target.value}`,
                    })
                  }
                  className="h-8 font-mono text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={page.id === activePageId ? 'gradient' : 'glass'}
                  onClick={() => {
                    selectPage(page.id);
                    onOpenChange(false);
                  }}
                >
                  {page.id === activePageId ? 'Editing' : 'Edit'}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={pages.length <= 1 || page.path === '/'}
                  aria-label={`Delete page ${page.name}`}
                  onClick={() => deletePage(page.id)}
                  className="h-8 w-8 text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAdd} className="space-y-3 border-t border-border/60 pt-4">
          <p className="text-xs font-semibold text-foreground">Add New Page</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Input
              placeholder="About"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (!newPath) {
                  setNewPath(`/${e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
                }
              }}
            />
            <Input
              placeholder="/about"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              className="font-mono text-xs"
            />
          </div>
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost">
                Done
              </Button>
            </ModalClose>
            <Button type="submit" variant="gradient" disabled={!newName.trim()}>
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Add Page
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
