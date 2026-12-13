'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Globe,
  HelpCircle,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useToast } from '@/hooks/use-toast';
import type { EnrichedDomain } from '@/lib/firebase/domains';
import type { ProjectDoc } from '@/lib/schemas/firestore';

interface DomainsManagerProps {
  projectId?: string;
}

export function DomainsManager({ projectId }: DomainsManagerProps) {
  const toast = useToast();
  const [domains, setDomains] = useState<EnrichedDomain[]>([]);
  const [projects, setProjects] = useState<ProjectDoc[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(projectId ?? '');
  const [hostnameInput, setHostnameInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busyDomainId, setBusyDomainId] = useState<string | null>(null);
  const [verifyDetails, setVerifyDetails] = useState<Record<string, string[]>>({});
  const [domainQuery, setDomainQuery] = useState('');
  const [domainStatus, setDomainStatus] = useState<'all' | 'verified' | 'pending' | 'failed'>(
    'all',
  );
  const [domainPage, setDomainPage] = useState(1);

  const DOMAINS_PAGE_SIZE = 6;
  const filteredDomains = useMemo(() => {
    const q = domainQuery.trim().toLowerCase();
    return domains.filter((d) => {
      if (domainStatus !== 'all' && d.verificationStatus !== domainStatus) return false;
      if (!q) return true;
      return d.id.toLowerCase().includes(q) || (d.projectName ?? '').toLowerCase().includes(q);
    });
  }, [domains, domainQuery, domainStatus]);

  useEffect(() => {
    setDomainPage(1);
  }, [domainQuery, domainStatus]);

  const domainTotalPages = Math.max(1, Math.ceil(filteredDomains.length / DOMAINS_PAGE_SIZE));
  const domainCurrentPage = Math.min(domainPage, domainTotalPages);
  const paginatedDomains = filteredDomains.slice(
    (domainCurrentPage - 1) * DOMAINS_PAGE_SIZE,
    domainCurrentPage * DOMAINS_PAGE_SIZE,
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const domainUrl = projectId
        ? `/api/domains?projectId=${encodeURIComponent(projectId)}`
        : '/api/domains';

      const [domainsRes, projectsRes] = await Promise.all([
        fetch(domainUrl, { cache: 'no-store' }),
        projectId ? Promise.resolve(null) : fetch('/api/projects', { cache: 'no-store' }),
      ]);

      const domainsJson = (await domainsRes.json()) as {
        domains?: EnrichedDomain[];
        error?: string;
      };
      if (!domainsRes.ok || !domainsJson.domains) {
        throw new Error(domainsJson.error ?? `Failed to load domains (${domainsRes.status})`);
      }
      setDomains(domainsJson.domains);

      if (projectsRes) {
        const projJson = (await projectsRes.json()) as { projects?: ProjectDoc[] };
        const list = projJson.projects ?? [];
        setProjects(list);
        if (!selectedProjectId && list[0]) {
          setSelectedProjectId(list[0].id);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load domains.');
    } finally {
      setLoading(false);
    }
  }, [projectId, selectedProjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Copied ${label}`);
    } catch {
      toast.info(value);
    }
  };

  const handleAddDomain = async (event: React.FormEvent) => {
    event.preventDefault();
    const targetProject = projectId ?? selectedProjectId;
    if (!targetProject || !hostnameInput.trim()) return;

    setAdding(true);
    try {
      const res = await fetch('/api/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: targetProject,
          hostname: hostnameInput.trim(),
        }),
      });
      const data = (await res.json()) as { domain?: EnrichedDomain; error?: string };
      if (!res.ok || !data.domain) {
        throw new Error(data.error ?? 'Failed to add custom domain.');
      }

      toast.success(`Added "${data.domain.id}". Configure the DNS records below to verify.`);
      setHostnameInput('');
      setDomains((prev) => [...prev, data.domain!]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to add domain.');
    } finally {
      setAdding(false);
    }
  };

  const handleVerify = async (domain: EnrichedDomain) => {
    setBusyDomainId(domain.id);
    try {
      const res = await fetch('/api/domains/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domainId: domain.id }),
      });
      const data = (await res.json()) as {
        domain?: EnrichedDomain;
        details?: string[];
        error?: string;
      };
      if (!res.ok || !data.domain) {
        throw new Error(data.error ?? 'Verification check failed.');
      }

      setDomains((prev) => prev.map((d) => (d.id === data.domain!.id ? data.domain! : d)));
      if (data.details) {
        setVerifyDetails((prev) => ({ ...prev, [domain.id]: data.details! }));
      }

      if (data.domain.verificationStatus === 'verified') {
        toast.success(`${domain.id} verified and free SSL is active!`);
      } else {
        toast.warning(`DNS verification ${data.domain.verificationStatus}. Check records below.`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to verify DNS.');
    } finally {
      setBusyDomainId(null);
    }
  };

  const handleSetPrimary = async (domain: EnrichedDomain) => {
    setBusyDomainId(domain.id);
    try {
      const res = await fetch(`/api/domains/${encodeURIComponent(domain.id)}`, {
        method: 'PATCH',
      });
      const data = (await res.json()) as { domain?: EnrichedDomain; error?: string };
      if (!res.ok || !data.domain) {
        throw new Error(data.error ?? 'Failed to update primary domain.');
      }
      toast.success(`${domain.id} is now the primary domain.`);
      setDomains((prev) =>
        prev.map((d) =>
          d.projectId === domain.projectId ? { ...d, isPrimary: d.id === domain.id } : d,
        ),
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to set primary domain.');
    } finally {
      setBusyDomainId(null);
    }
  };

  const handleDelete = async (domain: EnrichedDomain) => {
    setBusyDomainId(domain.id);
    try {
      const res = await fetch(`/api/domains/${encodeURIComponent(domain.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to remove domain.');
      }
      toast.success(`Removed "${domain.id}".`);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove domain.');
    } finally {
      setBusyDomainId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Custom Domain Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
            Add Custom Domain
          </CardTitle>
          <CardDescription>
            Point any domain or subdomain you own (e.g. <code>www.example.com</code> or{' '}
            <code>example.com</code>) to your CloudNest site with free SSL.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <form onSubmit={(e) => void handleAddDomain(e)} className="grid gap-3 sm:grid-cols-12">
            {!projectId ? (
              <div className="sm:col-span-4">
                <select
                  aria-label="Select project for domain"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="h-10 w-full rounded-2xl border border-input bg-background/60 px-3 text-xs text-foreground"
                >
                  {projects.length === 0 ? (
                    <option value="">Create a project first</option>
                  ) : (
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (/s/{p.slug})
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : null}

            <div className={projectId ? 'sm:col-span-9' : 'sm:col-span-5'}>
              <Input
                placeholder="app.yourdomain.com"
                value={hostnameInput}
                onChange={(e) => setHostnameInput(e.target.value)}
                aria-label="Custom domain hostname"
              />
            </div>

            <div className="sm:col-span-3">
              <Button
                type="submit"
                variant="gradient"
                className="w-full"
                loading={adding}
                disabled={!hostnameInput.trim() || (!projectId && !selectedProjectId)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Domain
              </Button>
            </div>
          </form>

          {/* Step-by-Step DNS Help */}
          <div className="rounded-[12px] border border-[#E5142B]/25 bg-[#E5142B]/5 p-4 text-xs text-muted-foreground">
            <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-foreground">
              <HelpCircle className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
              How custom domain verification works
            </p>
            <ol className="list-inside list-decimal space-y-1">
              <li>
                Enter your domain above and click <strong>Add Domain</strong>.
              </li>
              <li>
                Open your DNS provider (Cloudflare, Namecheap, Route53, etc.) and add both the{' '}
                <strong>TXT</strong> verification record and the <strong>CNAME / A</strong> routing
                record shown on your domain card.
              </li>
              <li>
                Click <strong>Verify</strong> to check live DNS propagation. Once verified, free SSL
                activates automatically and you can set it as your <strong>Primary</strong> domain.
              </li>
            </ol>
          </div>
        </CardContent>
      </Card>

      {/* Domain List */}
      {loading ? (
        <PageSkeleton cards={2} label="Loading project domains" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : domains.length === 0 ? (
        <EmptyState
          icon={Globe}
          title="No domains configured"
          description="Create a project or add a custom domain above to get started."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-border/70 bg-card/55 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={domainQuery}
                onChange={(e) => setDomainQuery(e.target.value)}
                placeholder="Search hostname or project..."
                className="pl-9"
                aria-label="Filter domains"
              />
            </div>
            <select
              aria-label="Filter domain verification status"
              value={domainStatus}
              onChange={(e) =>
                setDomainStatus(e.target.value as 'all' | 'verified' | 'pending' | 'failed')
              }
              className="h-9 rounded-2xl border border-input bg-background/60 px-3 text-xs font-medium text-foreground"
            >
              <option value="all">All statuses</option>
              <option value="verified">Active / Verified</option>
              <option value="pending">Pending DNS</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          {filteredDomains.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching domains"
              description="Try clearing your hostname query or status filter."
            />
          ) : null}

          {paginatedDomains.map((domain) => {
            const busy = busyDomainId === domain.id;
            const statusBadge =
              domain.verificationStatus === 'verified' ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  {domain.isPrimary ? 'Active' : 'Verified'}
                </Badge>
              ) : domain.verificationStatus === 'failed' ? (
                <Badge variant="destructive">
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  Verification Failed
                </Badge>
              ) : (
                <Badge variant="warning">Pending DNS</Badge>
              );

            return (
              <Card key={domain.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-semibold text-foreground">
                        {domain.id}
                      </span>
                      {domain.isPrimary ? (
                        <Badge variant="gradient">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          Primary
                        </Badge>
                      ) : null}
                      {statusBadge}
                      <Badge variant={domain.sslStatus === 'active' ? 'success' : 'outline'}>
                        {domain.sslStatus === 'active' ? (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        )}
                        {domain.sslStatus === 'active'
                          ? 'SSL: Active (HTTPS)'
                          : domain.verificationStatus === 'verified'
                            ? 'SSL: Edge Pending'
                            : 'SSL: Pending DNS'}
                      </Badge>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      {!projectId ? (
                        <>
                          Project:{' '}
                          <Link
                            href={`/dashboard/projects/${domain.projectId}`}
                            className="font-medium text-[#E5142B] hover:underline"
                          >
                            {domain.projectName}
                          </Link>{' '}
                          &bull;{' '}
                        </>
                      ) : null}
                      Type: <span className="capitalize">{domain.type}</span>
                      {domain.lastCheckedAt
                        ? ` • Last DNS check: ${new Date(domain.lastCheckedAt).toLocaleString()}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {domain.type === 'custom' ? (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        loading={busy}
                        onClick={() => void handleVerify(domain)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Verify
                      </Button>
                    ) : null}

                    {!domain.isPrimary && domain.verificationStatus === 'verified' ? (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleSetPrimary(domain)}
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                        Set Primary
                      </Button>
                    ) : null}

                    {domain.type === 'custom' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        aria-label={`Delete ${domain.id}`}
                        onClick={() => void handleDelete(domain)}
                        className="h-8 w-8 text-[#E5142B] hover:text-[#C20F23]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* DNS Records Table for Custom Domains */}
                {domain.type === 'custom' && domain.dnsRecords.length > 0 ? (
                  <div className="border-t border-border bg-background/50 p-5">
                    <p className="mb-3 text-xs font-semibold text-foreground">
                      Required DNS Records
                    </p>

                    <div className="overflow-x-auto rounded-[12px] border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border bg-background/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Type</th>
                            <th className="px-4 py-2.5 font-semibold">Name / Host</th>
                            <th className="px-4 py-2.5 font-semibold">Value / Target</th>
                            <th className="px-4 py-2.5 font-semibold">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {domain.dnsRecords.map((rec) => (
                            <tr key={`${rec.recordType}-${rec.name}`}>
                              <td className="px-4 py-2.5 font-mono font-semibold text-[#E5142B]">
                                {rec.recordType}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <code className="font-mono text-foreground">{rec.name}</code>
                                  <button
                                    type="button"
                                    aria-label={`Copy ${rec.recordType} host`}
                                    onClick={() =>
                                      void copyValue(`${rec.recordType} host`, rec.name)
                                    }
                                    className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <code className="max-w-[260px] truncate font-mono text-foreground">
                                    {rec.value}
                                  </code>
                                  <button
                                    type="button"
                                    aria-label={`Copy ${rec.recordType} value`}
                                    onClick={() =>
                                      void copyValue(`${rec.recordType} value`, rec.value)
                                    }
                                    className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                  >
                                    <Copy className="h-3 w-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-muted-foreground">{rec.purpose}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {verifyDetails[domain.id]?.length ? (
                      <div className="mt-3 space-y-1 rounded-xl border border-border/60 bg-background/50 p-3 text-[11px] text-muted-foreground">
                        {verifyDetails[domain.id]!.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            );
          })}

          <PaginationControls
            page={domainCurrentPage}
            pageSize={DOMAINS_PAGE_SIZE}
            totalItems={filteredDomains.length}
            onPageChange={setDomainPage}
            itemLabel="domains"
          />
        </div>
      )}
    </div>
  );
}
