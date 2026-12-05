'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, GitBranch, Globe, Lock, Rocket, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDeployment } from '@/lib/firebase/deployments';
import type { GitHubConnectionStatus, GitHubRepoSummary } from '@/lib/github/client';
import type { ProjectDoc } from '@/lib/schemas/firestore';
import { cn } from '@/lib/utils/cn';
import { slugifyProjectName } from '@/lib/utils/slug';

interface GitHubImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingProject?: ProjectDoc | null;
  onImported: (result: { project: ProjectDoc; deployment: EnrichedDeployment | null }) => void;
}

const OUTPUT_PRESETS = ['/', 'dist', 'build', 'out', 'public'];

export function GitHubImportModal({
  open,
  onOpenChange,
  existingProject,
  onImported,
}: GitHubImportModalProps) {
  const toast = useToast();
  const [status, setStatus] = useState<GitHubConnectionStatus | null>(null);
  const [repos, setRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [repoSearch, setRepoSearch] = useState('');

  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [branches, setBranches] = useState<string[]>(['main']);
  const [branch, setBranch] = useState('main');
  const [outputDir, setOutputDir] = useState('/');
  const [autoDeploy, setAutoDeploy] = useState(true);

  const [projectName, setProjectName] = useState('');
  const [projectSlug, setProjectSlug] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (existingProject?.githubRepo) {
      setOwner(existingProject.githubRepo.owner);
      setRepo(existingProject.githubRepo.repo);
      setBranch(existingProject.githubRepo.branch);
      setOutputDir(existingProject.githubRepo.rootDir);
      setAutoDeploy(existingProject.githubRepo.autoDeploy);
    } else {
      setOwner('');
      setRepo('');
      setBranch('main');
      setOutputDir('/');
      setAutoDeploy(true);
      setProjectName('');
      setProjectSlug('');
    }

    const loadConnectionAndRepos = async () => {
      setLoadingRepos(true);
      try {
        const statusRes = await fetch('/api/github/status', { cache: 'no-store' });
        if (statusRes.ok) {
          const st = (await statusRes.json()) as GitHubConnectionStatus;
          setStatus(st);
          if (st.connected) {
            const reposRes = await fetch('/api/github/repos', { cache: 'no-store' });
            if (reposRes.ok) {
              const reposData = (await reposRes.json()) as { repos?: GitHubRepoSummary[] };
              setRepos(reposData.repos ?? []);
            }
          }
        }
      } finally {
        setLoadingRepos(false);
      }
    };

    void loadConnectionAndRepos();
  }, [open, existingProject]);

  useEffect(() => {
    if (!open || !owner.trim() || !repo.trim()) return;

    let cancelled = false;
    fetch(
      `/api/github/branches?owner=${encodeURIComponent(owner.trim())}&repo=${encodeURIComponent(repo.trim())}`,
      { cache: 'no-store' },
    )
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { branches?: string[] };
        if (!cancelled && data.branches && data.branches.length > 0) {
          setBranches(data.branches);
          if (!data.branches.includes(branch)) {
            setBranch(data.branches[0]!);
          }
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [open, owner, repo, branch]);

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) => r.fullName.toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
  }, [repos, repoSearch]);

  const handleSelectRepo = (item: GitHubRepoSummary) => {
    setOwner(item.owner);
    setRepo(item.name);
    setBranch(item.defaultBranch || 'main');
    if (!existingProject) {
      setProjectName(item.name);
      setProjectSlug(slugifyProjectName(item.name));
    }
  };

  const handleImport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!owner.trim() || !repo.trim()) return;

    setImporting(true);
    try {
      const res = await fetch('/api/github/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: existingProject?.id,
          name: existingProject ? undefined : projectName.trim(),
          slug: existingProject ? undefined : projectSlug.trim(),
          owner: owner.trim(),
          repo: repo.trim(),
          branch: branch.trim() || 'main',
          outputDir: outputDir.trim() || '/',
          autoDeploy,
          deployImmediately: true,
        }),
      });

      const data = (await res.json()) as {
        project?: ProjectDoc;
        deployment?: EnrichedDeployment | null;
        importedCount?: number;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error ?? 'Failed to import GitHub repository.');
      }

      toast.success(
        `Imported ${data.importedCount ?? 0} file(s) from ${owner}/${repo} and triggered deploy!`,
      );
      onOpenChange(false);
      onImported({ project: data.project, deployment: data.deployment ?? null });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'GitHub import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-2xl">
        <ModalHeader>
          <div className="mb-1 flex items-center justify-between gap-2">
            <Badge variant="default">
              <GitBranch className="h-3 w-3" aria-hidden="true" />
              GitHub Repository Importer
            </Badge>
            {status?.connected ? (
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />@{status.login}
              </Badge>
            ) : null}
          </div>
          <ModalTitle>
            {existingProject
              ? `Link GitHub Repo to "${existingProject.name}"`
              : 'Import & Deploy from GitHub'}
          </ModalTitle>
          <ModalDescription>
            Select a repository, pick branch &amp; build output directory, and enable auto-deploy on
            push.
          </ModalDescription>
        </ModalHeader>

        <form onSubmit={(e) => void handleImport(e)} className="space-y-4">
          {/* Connected Repo Picker */}
          {loadingRepos ? (
            <Skeleton className="h-28 w-full" />
          ) : status?.connected && repos.length > 0 ? (
            <div className="space-y-2">
              <Input
                placeholder="Search your GitHub repositories..."
                leftIcon={<Search className="h-3.5 w-3.5" />}
                value={repoSearch}
                onChange={(e) => setRepoSearch(e.target.value)}
              />
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-border/70 bg-background/40 p-2">
                {filteredRepos.map((item) => {
                  const selected = owner === item.owner && repo === item.name;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRepo(item)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-xs transition-colors',
                        selected
                          ? 'bg-[#E5142B]/15 text-foreground ring-1 ring-[#E5142B]/50'
                          : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                      )}
                    >
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        {item.private ? (
                          <Lock className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                        ) : (
                          <Globe className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                        )}
                        {item.fullName}
                      </span>
                      <span className="font-mono text-[10px]">{item.defaultBranch}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : !status?.connected ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5142B]/25 bg-[#E5142B]/10 p-3.5 text-xs">
              <span className="text-muted-foreground">
                Connect your GitHub account for private repos, or enter any public{' '}
                <code>owner/repo</code> below.
              </span>
              <Button asChild variant="glass" size="sm">
                <a href="/api/github/connect?next=/dashboard/projects?action=github">
                  Connect GitHub
                </a>
              </Button>
            </div>
          ) : null}

          {/* Manual / Selected Owner + Repo + Branch */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Owner / Org"
              placeholder="vercel"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              required
            />
            <Input
              label="Repository"
              placeholder="next-portfolio"
              value={repo}
              onChange={(e) => {
                setRepo(e.target.value);
                if (!existingProject && !projectName) {
                  setProjectName(e.target.value);
                  setProjectSlug(slugifyProjectName(e.target.value));
                }
              }}
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="gh-branch" className="block text-xs font-medium text-foreground">
                Branch
              </label>
              <select
                id="gh-branch"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="h-10 w-full rounded-2xl border border-input bg-background/60 px-3 text-xs text-foreground"
              >
                {Array.from(new Set([branch, ...branches])).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Build Output Folder */}
          <div className="space-y-2">
            <Input
              label="Build Output Folder"
              placeholder="/ (root) or dist / out / build"
              value={outputDir}
              onChange={(e) => setOutputDir(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {OUTPUT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setOutputDir(preset)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 font-mono text-[11px]',
                    outputDir === preset
                      ? 'border-[#E5142B] bg-[#E5142B]/15 text-foreground'
                      : 'border-border/60 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {preset === '/' ? '/ (root)' : preset}
                </button>
              ))}
            </div>
          </div>

          {/* New Project Name/Slug if creating new */}
          {!existingProject ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="CloudNest Project Name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                required
              />
              <Input
                label="Site Slug"
                value={projectSlug}
                onChange={(e) =>
                  setProjectSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                }
                hint={`Live URL: /s/${projectSlug || 'my-site'}`}
                required
              />
            </div>
          ) : null}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-border/70 bg-background/40 px-4 py-3 text-xs">
            <input
              type="checkbox"
              checked={autoDeploy}
              onChange={(e) => setAutoDeploy(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-[#E5142B]"
            />
            <span>
              <strong className="text-foreground">Enable auto-deploy on push</strong> —
              automatically re-import and deploy when commits land on <code>{branch}</code>.
            </span>
          </label>

          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="ghost" disabled={importing}>
                Cancel
              </Button>
            </ModalClose>
            <Button
              type="submit"
              variant="gradient"
              loading={importing}
              disabled={!owner.trim() || !repo.trim()}
            >
              <Rocket className="h-4 w-4" aria-hidden="true" />
              Import &amp; Deploy
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
