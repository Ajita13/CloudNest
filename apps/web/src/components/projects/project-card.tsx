'use client';

import Link from 'next/link';
import {
  Copy,
  CopyPlus,
  ExternalLink,
  Globe,
  MoreVertical,
  Pencil,
  Rocket,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { useToast } from '@/hooks/use-toast';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { formatRelativeTime } from '@/lib/utils/format';

interface ProjectCardProps {
  project: ProjectDoc;
  viewMode: 'grid' | 'list';
  onDeploy: (project: ProjectDoc) => void;
  onRename: (project: ProjectDoc) => void;
  onDuplicate: (project: ProjectDoc) => void;
  onDelete: (project: ProjectDoc) => void;
}

const frameworkLabels: Record<ProjectDoc['framework'], string> = {
  static: 'Static HTML',
  react: 'React',
  'next-export': 'Next export',
  vite: 'Vite',
};

function getStatusVariant(
  status: ProjectDoc['status'],
): 'success' | 'warning' | 'destructive' | 'secondary' {
  if (status === 'live') return 'success';
  if (status === 'building') return 'warning';
  if (status === 'failed' || status === 'deleting') return 'destructive';
  return 'secondary';
}

export function ProjectCard({
  project,
  viewMode,
  onDeploy,
  onRename,
  onDuplicate,
  onDelete,
}: ProjectCardProps) {
  const toast = useToast();
  const isDeleting = project.status === 'deleting';

  const resolvedUrl =
    project.liveUrl.startsWith('http://') || project.liveUrl.startsWith('https://')
      ? project.liveUrl
      : typeof window !== 'undefined'
        ? `${window.location.origin}${project.liveUrl}`
        : project.liveUrl;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      toast.success(`Copied ${resolvedUrl}`);
    } catch {
      toast.info(resolvedUrl);
    }
  };

  const actionMenu = (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${project.name}`}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownTrigger>
      <DropdownContent align="end">
        <DropdownItem disabled={isDeleting} onSelect={() => onDeploy(project)}>
          <Rocket className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          Deploy
        </DropdownItem>
        <DropdownItem asChild>
          <Link href={`/dashboard/projects/${project.id}`}>
            <ExternalLink className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Open Workspace
          </Link>
        </DropdownItem>
        <DropdownItem disabled={isDeleting} onSelect={() => onRename(project)}>
          <Pencil className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          Rename
        </DropdownItem>
        <DropdownItem disabled={isDeleting} onSelect={() => onDuplicate(project)}>
          <CopyPlus className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          Duplicate
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem
          onSelect={() => onDelete(project)}
          className="text-[#E5142B] focus:text-[#C20F23]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {isDeleting ? 'Retry Deletion' : 'Delete'}
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );

  if (viewMode === 'list') {
    return (
      <Card hoverGlow className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="brand-gradient-subtle flex h-12 w-16 shrink-0 items-center justify-center rounded-[10px] border border-[#E5142B]/25">
            <Globe className="h-5 w-5 text-[#E5142B]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Link
                href={`/dashboard/projects/${project.id}`}
                className="truncate font-display text-base font-semibold text-foreground hover:text-[#E5142B]"
              >
                {project.name}
              </Link>
              <Badge variant={getStatusVariant(project.status)} className="capitalize">
                {project.status}
              </Badge>
              <Badge variant="outline">{frameworkLabels[project.framework]}</Badge>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => void copyUrl()}
                className="inline-flex items-center gap-1 font-mono text-[#E5142B] hover:underline"
              >
                {project.liveUrl}
                <Copy className="h-3 w-3" aria-hidden="true" />
              </button>
              <span>
                {project.publishedAt
                  ? `Deployed ${formatRelativeTime(project.publishedAt)}`
                  : `Updated ${formatRelativeTime(project.updatedAt)}`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDeleting ? (
            <Button type="button" variant="destructive" size="sm" onClick={() => onDelete(project)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Deletion
            </Button>
          ) : null}
          <Button asChild variant="glass" size="sm">
            <Link href={`/dashboard/projects/${project.id}`}>Manage</Link>
          </Button>
          {actionMenu}
        </div>
      </Card>
    );
  }

  return (
    <Card hoverGlow className="flex flex-col overflow-hidden">
      {/* Live-Preview Browser Thumbnail */}
      <Link
        href={`/dashboard/projects/${project.id}`}
        className="group relative block h-36 border-b border-[#2A2A30] bg-gradient-to-br from-[#0B0B0E] via-[#101014] to-[#24090D] p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-[#E5142B]" />
            <span className="h-2 w-2 rounded-full bg-[#888888]" />
            <span className="h-2 w-2 rounded-full bg-emerald-400/80" />
          </div>
          <Badge variant={getStatusVariant(project.status)} className="capitalize">
            {project.status}
          </Badge>
        </div>

        <div className="mt-4 space-y-1.5">
          <div className="h-2.5 w-2/3 rounded-full bg-white/85 transition-all group-hover:w-3/4" />
          <div className="h-2 w-1/2 rounded-full bg-[#E5142B]/70" />
        </div>

        <div className="mt-4 flex items-center justify-between text-[11px] text-[#888888]">
          <span className="rounded-lg bg-white/10 px-2 py-0.5 font-mono text-white">
            /s/{project.slug}
          </span>
          <span>{frameworkLabels[project.framework]}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/dashboard/projects/${project.id}`}
              className="truncate font-display text-base font-semibold text-foreground hover:text-[#E5142B]"
            >
              {project.name}
            </Link>
            {actionMenu}
          </div>

          <button
            type="button"
            onClick={() => void copyUrl()}
            className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-[#E5142B] hover:underline"
          >
            <Globe className="h-3 w-3" aria-hidden="true" />
            {project.liveUrl}
            <Copy className="h-3 w-3 opacity-70" aria-hidden="true" />
          </button>

          {project.description ? (
            <p className="mt-2.5 line-clamp-2 text-xs text-muted-foreground">
              {project.description}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
          {isDeleting ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => onDelete(project)}
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Retry Deletion
            </Button>
          ) : (
            <span>
              {project.publishedAt
                ? `Deployed ${formatRelativeTime(project.publishedAt)}`
                : `Created ${formatRelativeTime(project.createdAt)}`}
            </span>
          )}
          <span className="capitalize">{project.sourceType}</span>
        </div>
      </div>
    </Card>
  );
}
