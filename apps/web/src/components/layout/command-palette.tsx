'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileCode2, FolderPlus, GitBranch, Globe, Search, Upload } from 'lucide-react';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal';
import type { FileDoc, ProjectDoc } from '@/lib/schemas/firestore';
import { cn } from '@/lib/utils/cn';
import { useUiStore } from '@/store/use-ui-store';
import { DASHBOARD_NAV_ITEMS } from './dashboard-nav-items';

interface CommandEntry {
  id: string;
  label: string;
  subtitle: string;
  href: string;
  group: 'Pages' | 'Quick Actions' | 'Projects' | 'Files';
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
}

export function CommandPalette({ projects = [] }: { projects?: ProjectDoc[] }) {
  const router = useRouter();
  const open = useUiStore((state) => state.commandPaletteOpen);
  const setOpen = useUiStore((state) => state.setCommandPaletteOpen);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadedProjects, setLoadedProjects] = useState<ProjectDoc[]>(projects);
  const [loadedFiles, setLoadedFiles] = useState<Array<FileDoc & { projectName?: string }>>([]);

  useEffect(() => {
    if (projects.length > 0) {
      setLoadedProjects(projects);
    }
  }, [projects]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void (async () => {
      try {
        const [projRes, filesRes] = await Promise.all([
          projects.length === 0
            ? fetch('/api/projects', { cache: 'no-store' })
            : Promise.resolve(null),
          fetch('/api/files', { cache: 'no-store' }),
        ]);
        if (!active) return;
        if (projRes?.ok) {
          const projData = (await projRes.json()) as { projects?: ProjectDoc[] };
          if (projData.projects) setLoadedProjects(projData.projects);
        }
        if (filesRes.ok) {
          const fileData = (await filesRes.json()) as {
            files?: Array<FileDoc & { projectName?: string }>;
          };
          if (fileData.files) setLoadedFiles(fileData.files.slice(0, 60));
        }
      } catch {
        // Ignore palette background refresh errors
      }
    })();
    return () => {
      active = false;
    };
  }, [open, projects.length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  const entries = useMemo<CommandEntry[]>(() => {
    const pageItems: CommandEntry[] = DASHBOARD_NAV_ITEMS.map((item) => ({
      id: `nav-${item.href}`,
      label: item.label,
      subtitle: item.href,
      href: item.href,
      group: 'Pages',
      icon: item.icon,
      keywords: item.keywords,
    }));

    const quickActions: CommandEntry[] = [
      {
        id: 'qa-new-project',
        label: 'New Project',
        subtitle: 'Start from a template or visual builder',
        href: '/dashboard/projects?action=new',
        group: 'Quick Actions',
        icon: FolderPlus,
        keywords: ['create', 'new', 'site'],
      },
      {
        id: 'qa-upload-zip',
        label: 'Upload ZIP Bundle',
        subtitle: 'Deploy a static HTML/CSS/JS archive',
        href: '/dashboard/projects?action=zip',
        group: 'Quick Actions',
        icon: Upload,
        keywords: ['zip', 'upload', 'bundle'],
      },
      {
        id: 'qa-github-import',
        label: 'Import from GitHub',
        subtitle: 'Connect and deploy a GitHub repository',
        href: '/dashboard/projects?action=github',
        group: 'Quick Actions',
        icon: GitBranch,
        keywords: ['github', 'repo', 'git'],
      },
    ];

    const projectItems: CommandEntry[] = loadedProjects.map((project) => ({
      id: `proj-${project.id}`,
      label: project.name,
      subtitle: project.liveUrl,
      href: `/dashboard/projects/${project.id}`,
      group: 'Projects',
      icon: Globe,
      keywords: [project.slug, project.sourceType, project.status],
    }));

    const fileItems: CommandEntry[] = loadedFiles.slice(0, 35).map((file) => ({
      id: `file-${file.projectId}-${file.id}`,
      label: file.path,
      subtitle: file.projectName
        ? `${file.projectName} · Workspace file`
        : 'Project workspace file',
      href: `/dashboard/projects/${file.projectId}?tab=files`,
      group: 'Files',
      icon: FileCode2,
      keywords: [file.path, file.contentType, file.projectName ?? ''],
    }));

    return [...quickActions, ...projectItems, ...fileItems, ...pageItems];
  }, [loadedProjects, loadedFiles]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return entries;
    return entries.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.subtitle.toLowerCase().includes(term) ||
        entry.keywords.some((k) => k.toLowerCase().includes(term)),
    );
  }, [entries, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const handleSelect = (entry: CommandEntry) => {
    setOpen(false);
    setQuery('');
    router.push(entry.href);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filtered[selectedIndex];
      if (target) handleSelect(target);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery('');
      }}
    >
      <ModalContent className="max-w-xl overflow-hidden p-0">
        <ModalHeader className="sr-only">
          <ModalTitle>Command Palette</ModalTitle>
          <ModalDescription>Search CloudNest pages, projects, and quick actions.</ModalDescription>
        </ModalHeader>

        <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search projects, files, pages, or actions..."
            aria-label="Command palette search"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden rounded-lg border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2" role="listbox" aria-label="Search results">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              No matching pages, projects, or actions.
            </p>
          ) : (
            filtered.map((entry, index) => {
              const Icon = entry.icon;
              const active = index === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => handleSelect(entry)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 text-left transition-colors',
                    active
                      ? 'bg-[#E5142B]/15 text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 text-[#E5142B]" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {entry.label}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {entry.subtitle}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-border/70 px-2 py-0.5 text-[10px] text-muted-foreground">
                    {entry.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">↑↓</kbd> Navigate
            &bull; <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Enter</kbd>{' '}
            Open &bull;{' '}
            <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Esc</kbd> Close
          </span>
          <span>
            Editor:{' '}
            <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Ctrl/⌘+S</kbd>{' '}
            Save
          </span>
        </div>
      </ModalContent>
    </Modal>
  );
}
