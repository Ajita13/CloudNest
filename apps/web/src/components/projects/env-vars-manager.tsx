'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { MaskedEnvVar } from '@/lib/firebase/env-vars';

export function EnvVarsManager({ projectId }: { projectId: string }) {
  const toast = useToast();
  const [vars, setVars] = useState<MaskedEnvVar[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyInput, setKeyInput] = useState('');
  const [valueInput, setValueInput] = useState('');
  const [target, setTarget] = useState<'all' | 'production' | 'preview'>('all');
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  const loadEnvVars = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/env`, { cache: 'no-store' });
      const data = (await res.json()) as { envVars?: MaskedEnvVar[]; error?: string };
      if (res.ok && data.envVars) {
        setVars(data.envVars);
      }
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadEnvVars();
  }, [loadEnvVars]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!keyInput.trim() || !valueInput) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/env`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: keyInput.trim().toUpperCase(),
          value: valueInput,
          target,
        }),
      });
      const data = (await res.json()) as { envVar?: MaskedEnvVar; error?: string };
      if (!res.ok || !data.envVar) {
        throw new Error(data.error ?? 'Failed to save environment variable.');
      }

      toast.success(`Encrypted and saved ${data.envVar.key}.`);
      setKeyInput('');
      setValueInput('');
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[data.envVar!.id];
        return next;
      });
      await loadEnvVars();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save variable.');
    } finally {
      setSaving(false);
    }
  };

  const toggleReveal = async (item: MaskedEnvVar) => {
    if (revealed[item.id] !== undefined) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }

    try {
      const res = await fetch(`/api/projects/${projectId}/env/${item.id}`, { cache: 'no-store' });
      const data = (await res.json()) as { value?: string; error?: string };
      if (!res.ok || data.value === undefined) {
        throw new Error(data.error ?? 'Failed to decrypt variable.');
      }
      setRevealed((prev) => ({ ...prev, [item.id]: data.value! }));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to reveal secret.');
    }
  };

  const handleDelete = async (item: MaskedEnvVar) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/env/${item.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setVars((prev) => prev.filter((v) => v.id !== item.id));
      toast.success(`Removed ${item.key}`);
    } catch {
      toast.error('Unable to delete variable.');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
          Environment Variables (AES-256-GCM Encrypted)
        </CardTitle>
        <CardDescription>
          Secrets are encrypted server-side before storage in Firestore and masked by default.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form onSubmit={(e) => void handleSave(e)} className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <Input
              placeholder="API_PUBLIC_TOKEN"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
              aria-label="Variable key"
            />
          </div>
          <div className="sm:col-span-4">
            <Input
              type="password"
              placeholder="Secret value..."
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              aria-label="Variable value"
            />
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Target environment"
              value={target}
              onChange={(e) => setTarget(e.target.value as 'all' | 'production' | 'preview')}
              className="h-10 w-full rounded-[10px] border border-input bg-background/60 px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
            >
              <option value="all">All</option>
              <option value="production">Production</option>
              <option value="preview">Preview</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              variant="gradient"
              className="w-full"
              loading={saving}
              disabled={!keyInput.trim() || !valueInput}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </Button>
          </div>
        </form>

        {loading ? (
          <Skeleton className="h-16 w-full" />
        ) : vars.length === 0 ? (
          <p className="rounded-2xl border border-border/60 bg-background/40 p-4 text-center text-xs text-muted-foreground">
            No encrypted environment variables configured yet.
          </p>
        ) : (
          <div className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-background/40">
            {vars.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <code className="font-mono font-semibold text-foreground">{item.key}</code>
                  <Badge variant="outline" className="capitalize">
                    {item.target}
                  </Badge>
                  <code className="truncate font-mono text-muted-foreground">
                    {revealed[item.id] ?? item.maskedPreview}
                  </code>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={revealed[item.id] ? `Hide ${item.key}` : `Reveal ${item.key}`}
                    onClick={() => void toggleReveal(item)}
                  >
                    {revealed[item.id] ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-[#E5142B] hover:text-[#C20F23]"
                    aria-label={`Delete ${item.key}`}
                    onClick={() => void handleDelete(item)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
