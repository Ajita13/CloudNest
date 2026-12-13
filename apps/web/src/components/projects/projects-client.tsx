'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FolderPlus, GitBranch, LayoutGrid, List, Search } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useToast } from '@/hooks/use-toast';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { DeleteProjectModal } from './delete-project-modal';
import { NewProjectWizard } from './new-project-wizard';
import { ProjectCard } from './project-card';
import { RenameProjectModal } from './rename-project-modal';
import { DeployTriggerModal } from '@/components/deployments/deploy-trigger-modal';
import { GitHubImportModal } from '@/components/github/github-import-modal';

type StatusFilter = 'all' | 'live' | 'draft' | 'failed' | 'paused';
type SortOption = 'updated' | 'name' | 'created';
const PROJECTS_PAGE_SIZE = 9;

export function ProjectsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('updated');

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardMethod, setWizardMethod] = useState<ProjectDoc['sourceType']>('template');
  const [renamingProject, setRenamingProject] = useState<ProjectDoc | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectDoc | null>(null);
  const [deployingProject, setDeployingProject] = useState<ProjectDoc | null>(null);
  const [githubImportOpen, setGithubImportOpen] = useState(false);

  useEffect(() => {
    const action = searchParams.get('action');
    if (action === 'new') {
      setWizardMethod('template');
      setWizardOpen(true);
    } else if (action === 'zip') {
      setWizardMethod('zip');
      setWizardOpen(true);
    } else if (action === 'github') {
      setGithubImportOpen(true);
    }
  }, [searchParams]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/projects', { cache: 'no-store' });
      const data = (await response.json()) as { projects?: ProjectDoc[]; error?: string };
      if (!response.ok || !data.projects) {
        throw new Error(data.error ?? `Failed to load projects (${response.status})`);
      }
      setProjects(data.projects);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to fetch projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleDuplicate = async (project: ProjectDoc) => {
    try {
      const response = await fetch(`/api/projects/${project.id}/duplicate`, {
        method: 'POST',
      });
      const data = (await response.json()) as { project?: ProjectDoc; error?: string };
      if (!response.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to duplicate project.');
      }
      toast.success(`Duplicated "${project.name}" as "${data.project.name}".`);
      setProjects((prev) => [data.project!, ...prev]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not duplicate project.');
    }
  };

  const [page, setPage] = useState(1);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.slug.toLowerCase().includes(q) ||
          item.framework.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [projects, search, statusFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / PROJECTS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedProjects = filteredProjects.slice(
    (currentPage - 1) * PROJECTS_PAGE_SIZE,
    currentPage * PROJECTS_PAGE_SIZE,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Projects</h1>
            <Badge variant="outline">{projects.length}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Create, organize, and manage your CloudNest websites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="glass" onClick={() => setGithubImportOpen(true)}>
            <GitBranch className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Import GitHub
          </Button>
          <Button
            type="button"
            variant="gradient"
            onClick={() => {
              setWizardMethod('template');
              setWizardOpen(true);
            }}
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            New Project
          </Button>
        </div>
      </div>

      {/* Filters, Search, Sort & View Toggle */}
      <div className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="w-full lg:max-w-sm">
          <Input
            placeholder="Search by name, slug, or framework..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search projects"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-2xl border border-border/70 bg-background/40 p-1">
            {(['all', 'live', 'draft', 'paused', 'failed'] as StatusFilter[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition-all ${
                  statusFilter === status
                    ? 'brand-gradient text-white shadow-glow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-9 rounded-2xl border border-input bg-background/60 px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="updated">Recently Updated</option>
            <option value="created">Newest Created</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <div className="flex items-center gap-1 rounded-2xl border border-border/70 bg-background/40 p-1">
            <Button
              type="button"
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8 rounded-xl"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8 rounded-xl"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <PageSkeleton cards={6} label="Loading your projects" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadProjects()} />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="Create your first CloudNest site"
          description="Launch from a starter template, blank canvas, ZIP archive, or GitHub repository with an instant <slug>.cloudnest.app URL."
          action={
            <Button
              type="button"
              variant="gradient"
              onClick={() => {
                setWizardMethod('template');
                setWizardOpen(true);
              }}
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              New Project
            </Button>
          }
        />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching projects"
          description="Try clearing your search query or switching the status filter."
          action={
            <Button
              type="button"
              variant="glass"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div
            className={
              viewMode === 'grid' ? 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3'
            }
          >
            {paginatedProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                viewMode={viewMode}
                onDeploy={setDeployingProject}
                onRename={setRenamingProject}
                onDuplicate={(item) => void handleDuplicate(item)}
                onDelete={setDeletingProject}
              />
            ))}
          </div>
          <PaginationControls
            page={currentPage}
            pageSize={PROJECTS_PAGE_SIZE}
            totalItems={filteredProjects.length}
            onPageChange={setPage}
            itemLabel="projects"
          />
        </div>
      )}

      {/* Modals */}
      <NewProjectWizard
        open={wizardOpen}
        initialMethod={wizardMethod}
        onOpenChange={setWizardOpen}
        onCreated={(created) => {
          setProjects((prev) => [created, ...prev]);
          router.push(`/dashboard/projects/${created.id}`);
        }}
      />

      <RenameProjectModal
        project={renamingProject}
        onOpenChange={(open) => {
          if (!open) setRenamingProject(null);
        }}
        onUpdated={(updated) => {
          setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
      />

      <DeleteProjectModal
        project={deletingProject}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null);
        }}
        onDeleted={(deletedId) => {
          setProjects((prev) => prev.filter((p) => p.id !== deletedId));
        }}
      />

      {deployingProject ? (
        <DeployTriggerModal
          projectId={deployingProject.id}
          projectName={deployingProject.name}
          projectSlug={deployingProject.slug}
          open={Boolean(deployingProject)}
          onOpenChange={(open) => {
            if (!open) setDeployingProject(null);
          }}
          onDeployed={(dep) => {
            router.push(`/dashboard/deployments/${dep.id}`);
          }}
        />
      ) : null}

      <GitHubImportModal
        open={githubImportOpen}
        onOpenChange={setGithubImportOpen}
        onImported={(res) => {
          setProjects((prev) => [res.project, ...prev]);
          if (res.deployment) {
            router.push(`/dashboard/deployments/${res.deployment.id}`);
          } else {
            router.push(`/dashboard/projects/${res.project.id}`);
          }
        }}
      />
    </div>
  );
}
