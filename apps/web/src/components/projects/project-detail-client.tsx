'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  Copy,
  CopyPlus,
  ExternalLink,
  Files,
  Globe,
  HardDrive,
  Pencil,
  Rocket,
  Settings,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import type { DomainDoc, ProjectDoc } from '@/lib/schemas/firestore';
import { formatBytes, formatRelativeTime } from '@/lib/utils/format';
import { DeleteProjectModal } from './delete-project-modal';
import { EnvVarsManager } from './env-vars-manager';
import { ProjectArchitectureSummary } from './project-architecture-summary';
import { RenameProjectModal } from './rename-project-modal';
import { SubmissionsTab } from './submissions-tab';
import { BuilderWorkspace } from '@/components/builder/builder-workspace';
import { DeployTriggerModal } from '@/components/deployments/deploy-trigger-modal';
import { DeploymentsHistoryList } from '@/components/deployments/deployments-history-list';
import { FilesTab } from '@/components/files/files-tab';
import { ProjectGitHubCard } from '@/components/github/project-github-card';
import { DomainsManager } from '@/components/domains/domains-manager';
import { AnalyticsView } from '@/components/analytics/analytics-view';

interface WorkspacePayload {
  project: ProjectDoc;
  deployments: EnrichedDeployment[];
  domains: DomainDoc[];
  totalVisits: number;
}

const frameworkLabels: Record<ProjectDoc['framework'], string> = {
  static: 'Static HTML',
  react: 'React',
  'next-export': 'Next export',
  vite: 'Vite',
};

const VALID_PROJECT_TABS = new Set([
  'overview',
  'files',
  'builder',
  'deployments',
  'domains',
  'analytics',
  'submissions',
  'settings',
]);

export function ProjectDetailClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const initialTab = searchParams.get('tab');

  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(
    initialTab && VALID_PROJECT_TABS.has(initialTab) ? initialTab : 'overview',
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && VALID_PROJECT_TABS.has(paramTab)) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    if (nextTab === 'overview') {
      params.delete('tab');
    } else {
      params.set('tab', nextTab);
    }
    const qs = params.toString();
    router.replace(
      qs ? `/dashboard/projects/${projectId}?${qs}` : `/dashboard/projects/${projectId}`,
      {
        scroll: false,
      },
    );
  };

  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deployOpen, setDeployOpen] = useState(false);
  const [duplicating, setDuplicating] = useState(false);

  const [settingsName, setSettingsName] = useState('');
  const [settingsDesc, setSettingsDesc] = useState('');
  const [settingsFramework, setSettingsFramework] = useState<ProjectDoc['framework']>('static');
  const [savingSettings, setSavingSettings] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}`, { cache: 'no-store' });
      const data = (await response.json()) as WorkspacePayload & { error?: string };
      if (!response.ok || !data.project) {
        throw new Error(data.error ?? `Unable to load project (${response.status})`);
      }
      setWorkspace(data);
      setSettingsName(data.project.name);
      setSettingsDesc(data.project.description);
      setSettingsFramework(data.project.framework);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load project.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleDuplicate = async () => {
    if (!workspace) return;
    setDuplicating(true);
    try {
      const res = await fetch(`/api/projects/${workspace.project.id}/duplicate`, {
        method: 'POST',
      });
      const data = (await res.json()) as { project?: ProjectDoc; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to duplicate project.');
      }
      toast.success(`Duplicated as "${data.project.name}".`);
      router.push(`/dashboard/projects/${data.project.id}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to duplicate project.');
    } finally {
      setDuplicating(false);
    }
  };

  const handleSaveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!workspace || workspace.project.status === 'deleting' || settingsName.trim().length < 2) {
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/projects/${workspace.project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: settingsName.trim(),
          description: settingsDesc.trim(),
          framework: settingsFramework,
        }),
      });
      const data = (await res.json()) as { project?: ProjectDoc; error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to save settings.');
      }
      setWorkspace((prev) => (prev ? { ...prev, project: data.project! } : prev));
      toast.success('Project settings updated.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) {
    return <PageSkeleton cards={3} label="Loading project workspace" />;
  }

  if (error || !workspace) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/dashboard/projects">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Projects
          </Link>
        </Button>
        <ErrorState message={error ?? 'Project not found.'} onRetry={() => void loadWorkspace()} />
      </div>
    );
  }

  const { project, deployments, domains, totalVisits } = workspace;
  const isDeleting = project.status === 'deleting';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <Link
            href="/dashboard/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Projects
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {project.name}
            </h1>
            <Badge
              variant={
                project.status === 'live'
                  ? 'success'
                  : project.status === 'failed' || isDeleting
                    ? 'destructive'
                    : 'secondary'
              }
              className="capitalize"
            >
              {project.status}
            </Badge>
            <Badge variant="outline">{frameworkLabels[project.framework]}</Badge>
          </div>

          <button
            type="button"
            onClick={() => {
              const targetUrl =
                project.liveUrl.startsWith('http://') || project.liveUrl.startsWith('https://')
                  ? project.liveUrl
                  : `${window.location.origin}${project.liveUrl}`;
              void navigator.clipboard
                ?.writeText(targetUrl)
                .then(() => toast.success(`Copied ${targetUrl}`))
                .catch(() => toast.info(targetUrl));
            }}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#E5142B] hover:underline"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {project.liveUrl}
            <Copy className="h-3 w-3 opacity-75" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="gradient"
            size="sm"
            disabled={isDeleting}
            onClick={() => setDeployOpen(true)}
          >
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            Deploy
          </Button>
          {project.status === 'live' ? (
            <Button asChild variant="glass" size="sm">
              <a href={project.liveUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Live Site
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting}
            onClick={() => setRenameOpen(true)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Rename
          </Button>
          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={isDeleting}
            loading={duplicating}
            onClick={() => void handleDuplicate()}
          >
            <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Duplicate
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {isDeleting ? 'Retry Deletion' : 'Delete'}
          </Button>
        </div>
      </div>

      {/* 8 Workspace Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1.5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="files">Files</TabsTrigger>
          <TabsTrigger value="builder">Builder</TabsTrigger>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
          <TabsTrigger value="domains">Domains</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="submissions">Form Leads</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Source &amp; Framework</CardDescription>
                <CardTitle className="capitalize">
                  {project.sourceType} &bull; {frameworkLabels[project.framework]}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Created {formatRelativeTime(project.createdAt)}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Bundle Size</CardDescription>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                  {formatBytes(project.totalBytes)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {deployments.length} total deployment(s)
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Visits</CardDescription>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                  {totalVisits.toLocaleString()}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Tracked on {domains.length} domain(s)
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Project Summary</CardTitle>
              <CardDescription>
                {project.description || 'No description provided yet. Update it in Settings.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="gradient"
                size="sm"
                onClick={() => setActiveTab('builder')}
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Open Builder Tab
              </Button>
              <Button type="button" variant="glass" size="sm" onClick={() => setActiveTab('files')}>
                <Files className="h-3.5 w-3.5" aria-hidden="true" />
                Manage Files
              </Button>
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => setActiveTab('settings')}
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                Project Settings
              </Button>
            </CardContent>
          </Card>

          <ProjectArchitectureSummary
            project={project}
            onOpenBuilder={() => setActiveTab('builder')}
            onOpenDeployModal={() => setDeployOpen(true)}
          />
        </TabsContent>

        <TabsContent value="files">
          <FilesTab projectId={project.id} />
        </TabsContent>

        <TabsContent value="builder">
          <BuilderWorkspace
            project={project}
            onDraftSaved={(savedDoc) =>
              setWorkspace((prev) =>
                prev
                  ? {
                      ...prev,
                      project: { ...prev.project, builderState: savedDoc },
                    }
                  : prev,
              )
            }
            onExported={() => {
              void loadWorkspace();
              setActiveTab('files');
            }}
          />
        </TabsContent>

        <TabsContent value="deployments" className="space-y-5">
          <ProjectGitHubCard
            project={project}
            onProjectUpdated={(updated) =>
              setWorkspace((prev) => (prev ? { ...prev, project: updated } : prev))
            }
            onDeploymentTriggered={(dep) => router.push(`/dashboard/deployments/${dep.id}`)}
          />
          <DeploymentsHistoryList
            deployments={deployments.map((d) => ({
              ...d,
              projectName: d.projectName ?? project.name,
              projectSlug: d.projectSlug ?? project.slug,
              liveUrl: d.liveUrl ?? project.liveUrl,
            }))}
            showProjectName={false}
            actionsDisabled={isDeleting}
            onRolledBack={() => void loadWorkspace()}
            onRedeployed={(created) => router.push(`/dashboard/deployments/${created.id}`)}
            onDeleted={() => void loadWorkspace()}
          />
        </TabsContent>

        <TabsContent value="domains">
          <DomainsManager projectId={project.id} />
        </TabsContent>

        <TabsContent value="analytics">
          <AnalyticsView projectId={project.id} />
        </TabsContent>

        <TabsContent value="submissions">
          <SubmissionsTab projectId={project.id} projectSlug={project.slug} disabled={isDeleting} />
        </TabsContent>

        <TabsContent value="settings" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>General Settings</CardTitle>
              <CardDescription>
                Update your site&apos;s display name, framework metadata, and description.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
                <Input
                  label="Project Name"
                  value={settingsName}
                  onChange={(e) => setSettingsName(e.target.value)}
                />
                <Input
                  label="Description"
                  value={settingsDesc}
                  onChange={(e) => setSettingsDesc(e.target.value)}
                />
                <div className="space-y-1.5">
                  <label
                    htmlFor="project-framework"
                    className="block text-xs font-medium text-foreground"
                  >
                    Framework
                  </label>
                  <select
                    id="project-framework"
                    value={settingsFramework}
                    onChange={(e) =>
                      setSettingsFramework(e.target.value as ProjectDoc['framework'])
                    }
                    className="flex h-10 w-full rounded-2xl border border-input bg-background/60 px-4 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="static">Static HTML</option>
                    <option value="react">React</option>
                    <option value="next-export">Next export</option>
                    <option value="vite">Vite</option>
                  </select>
                </div>
                <Button
                  type="submit"
                  variant="gradient"
                  disabled={isDeleting || settingsName.trim().length < 2}
                  loading={savingSettings}
                >
                  Save Changes
                </Button>
              </form>
            </CardContent>
          </Card>

          <EnvVarsManager projectId={project.id} />

          <Card className="border-red-500/30">
            <CardHeader>
              <CardTitle className="text-red-400">Danger Zone</CardTitle>
              <CardDescription>
                Permanently delete this site and release <code>/s/{project.slug}</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {isDeleting ? 'Retry Deletion' : 'Delete Project'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <RenameProjectModal
        project={renameOpen ? project : null}
        onOpenChange={setRenameOpen}
        onUpdated={(updated) => {
          setWorkspace((prev) => (prev ? { ...prev, project: updated } : prev));
          setSettingsName(updated.name);
        }}
      />

      <DeleteProjectModal
        project={deleteOpen ? project : null}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          router.push('/dashboard/projects');
        }}
      />

      <DeployTriggerModal
        projectId={project.id}
        projectName={project.name}
        projectSlug={project.slug}
        open={deployOpen}
        onOpenChange={setDeployOpen}
        onDeployed={(dep) => {
          router.push(`/dashboard/deployments/${dep.id}`);
        }}
      />
    </div>
  );
}
