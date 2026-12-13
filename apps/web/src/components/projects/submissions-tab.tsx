'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Inbox,
  Mail,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PageSkeleton } from '@/components/shared/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { useToast } from '@/hooks/use-toast';
import type { FormSubmissionDoc } from '@/lib/schemas/firestore';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatRelativeTime } from '@/lib/utils/format';

const PAGE_SIZE = 8;

const STATUS_BADGE: Record<
  FormSubmissionDoc['status'],
  { label: string; variant: 'warning' | 'success' | 'secondary' }
> = {
  pending_review: { label: 'Pending review', variant: 'warning' },
  reviewed: { label: 'Reviewed', variant: 'success' },
  archived: { label: 'Archived', variant: 'secondary' },
};

export function SubmissionsTab({
  projectId,
  projectSlug,
  disabled = false,
}: {
  projectId: string;
  projectSlug: string;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [submissions, setSubmissions] = useState<FormSubmissionDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FormSubmissionDoc['status']>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | FormSubmissionDoc['formType']>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [page, setPage] = useState(1);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/submissions`, { cache: 'no-store' });
      const data = (await res.json()) as { submissions?: FormSubmissionDoc[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `Unable to load form leads (${res.status})`);
      }
      setSubmissions(data.submissions ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load form submissions.');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...submissions]
      .filter((item) => {
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (typeFilter !== 'all' && item.formType !== typeFilter) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          item.message.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [submissions, query, statusFilter, typeFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, typeFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleStatusChange = async (
    submission: FormSubmissionDoc,
    nextStatus: FormSubmissionDoc['status'],
  ) => {
    if (disabled) return;
    setBusyId(submission.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/submissions/${submission.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { submission?: FormSubmissionDoc; error?: string };
      if (!res.ok || !data.submission) {
        throw new Error(data.error ?? 'Unable to update status.');
      }
      setSubmissions((prev) =>
        prev.map((item) => (item.id === submission.id ? data.submission! : item)),
      );
      toast.success(`Marked lead from ${submission.name} as ${STATUS_BADGE[nextStatus].label}.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (submission: FormSubmissionDoc) => {
    if (disabled) return;
    setBusyId(submission.id);
    try {
      const res = await fetch(`/api/projects/${projectId}/submissions/${submission.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? 'Unable to delete submission.');
      }
      setSubmissions((prev) => prev.filter((item) => item.id !== submission.id));
      toast.success(`Deleted submission from ${submission.name}.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      `${projectSlug}-form-leads`,
      [
        'Reference ID',
        'Type',
        'Status',
        'Name',
        'Email',
        'Reservation Date',
        'Guests',
        'Message',
        'Submitted At',
      ],
      filtered.map((item) => [
        item.id.slice(-6).toUpperCase(),
        item.formType,
        item.status,
        item.name,
        item.email,
        item.reservationDate ?? '',
        item.guests ?? '',
        item.message,
        item.createdAt,
      ]),
    );
    toast.success(`Exported ${filtered.length} lead${filtered.length === 1 ? '' : 's'} to CSV.`);
  };

  if (loading) return <PageSkeleton />;
  if (error) return <ErrorState message={error} onRetry={() => void loadSubmissions()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/55 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, notes, ref..."
            className="pl-10"
            aria-label="Search form submissions"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter lead status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | FormSubmissionDoc['status'])}
            className="h-9 rounded-2xl border border-border/70 bg-background/70 px-3 text-xs text-foreground"
          >
            <option value="all">All statuses</option>
            <option value="pending_review">Pending review</option>
            <option value="reviewed">Reviewed</option>
            <option value="archived">Archived</option>
          </select>

          <select
            aria-label="Filter form type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | FormSubmissionDoc['formType'])}
            className="h-9 rounded-2xl border border-border/70 bg-background/70 px-3 text-xs text-foreground"
          >
            <option value="all">All forms</option>
            <option value="reservation">Reservations</option>
            <option value="contact">Contact inquiries</option>
          </select>

          <select
            aria-label="Sort form leads"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'name')}
            className="h-9 rounded-2xl border border-border/70 bg-background/70 px-3 text-xs text-foreground"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name (A-Z)</option>
          </select>

          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={submissions.length === 0 ? 'No form leads received yet' : 'No matching form leads'}
          description={
            submissions.length === 0
              ? 'Reservations and contact inquiries submitted on your live site will appear here for review and CSV export.'
              : 'Try adjusting your search keyword, status filter, or form type.'
          }
        />
      ) : (
        <div className="space-y-3">
          {pageItems.map((item) => {
            const badge = STATUS_BADGE[item.status];
            const isBusy = busyId === item.id;
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{item.name}</span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <Badge variant="secondary" className="capitalize">
                        {item.formType}
                      </Badge>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        #{item.id.slice(-6).toUpperCase()}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 break-all">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.email}
                      </span>
                      {item.formType === 'reservation' && item.reservationDate ? (
                        <span className="inline-flex items-center gap-1 text-foreground/90">
                          <Users className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                          {item.guests ?? 1} guest{item.guests === 1 ? '' : 's'} &bull;{' '}
                          {item.reservationDate}
                        </span>
                      ) : null}
                      <span>{formatRelativeTime(item.createdAt)}</span>
                    </div>

                    {item.message ? (
                      <p className="rounded-xl border border-border/50 bg-background/50 px-3 py-2 text-xs text-foreground/90">
                        {item.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    {item.status !== 'reviewed' ? (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        disabled={disabled || isBusy}
                        loading={isBusy}
                        onClick={() => void handleStatusChange(item, 'reviewed')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        Mark Reviewed
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        disabled={disabled || isBusy}
                        onClick={() => void handleStatusChange(item, 'pending_review')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reopen
                      </Button>
                    )}

                    {item.status !== 'archived' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={disabled || isBusy}
                        onClick={() => void handleStatusChange(item, 'archived')}
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        Archive
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={disabled || isBusy}
                      aria-label={`Delete submission from ${item.name}`}
                      onClick={() => void handleDelete(item)}
                      className="text-red-400 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          <PaginationControls
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={filtered.length}
            onPageChange={setPage}
            itemLabel="leads"
          />
        </div>
      )}
    </div>
  );
}
