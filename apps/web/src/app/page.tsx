'use client';

import { useEffect, useState } from 'react';
import { Cloud, CheckCircle2, AlertCircle, Server, Terminal } from 'lucide-react';
import { StatusPill } from '@cloudnest/ui';
import { parseWebEnv } from '@cloudnest/shared';

interface ApiHealth {
  status: string;
  service: string;
  environment?: string;
  timestamp?: string;
}

const webEnv = parseWebEnv({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
});

export default function HomePage() {
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${webEnv.NEXT_PUBLIC_API_URL}/health`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as ApiHealth;
      })
      .then((data) => {
        if (active) {
          setHealth(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'API unreachable');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050816] px-6 py-16 text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(99,102,241,0.22),transparent_50%),radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.16),transparent_45%)]" />

      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-slate-800/80 bg-slate-950/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/25">
              <Cloud className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">CloudNest</h1>
              <p className="text-xs text-slate-400">Phase 0 Monorepo Foundation</p>
            </div>
          </div>

          <StatusPill
            label={health ? 'API Health: OK' : error ? 'API Offline' : 'Checking API...'}
            tone={health ? 'success' : error ? 'warning' : 'info'}
            icon={
              health ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )
            }
          />
        </div>

        <p className="mt-6 text-sm leading-relaxed text-slate-300">
          Next.js 15 App Router, NestJS API, BullMQ Worker, shared Zod environment validation, and
          Docker infrastructure scaffolding are initialized and wired via Turborepo + pnpm
          workspaces.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Server className="h-4 w-4 text-indigo-400" />
              <span>API Endpoint</span>
            </div>
            <p className="mt-1.5 font-mono text-xs text-slate-200">{webEnv.NEXT_PUBLIC_API_URL}</p>
            <p className="mt-1 text-xs text-slate-400">
              {health
                ? `Service: ${health.service} (${health.environment})`
                : (error ?? 'Connecting...')}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Terminal className="h-4 w-4 text-cyan-400" />
              <span>Workspace Stack</span>
            </div>
            <p className="mt-1.5 font-mono text-xs text-slate-200">
              apps/web &bull; apps/api &bull; apps/worker
            </p>
            <p className="mt-1 text-xs text-slate-400">packages/shared &bull; packages/ui</p>
          </div>
        </div>
      </div>
    </main>
  );
}
