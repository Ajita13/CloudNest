'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void error;
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-lg rounded-[14px] border border-border bg-card p-8 text-center shadow-card">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[12px] border border-[#E5142B]/30 bg-[#E5142B]/10 text-[#E5142B]">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#E5142B]">
          500 &bull; Unexpected Error
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          CloudNest encountered an unexpected error while rendering this view. Try recovering below
          or return home.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-muted-foreground">Digest: {error.digest}</p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" variant="default" onClick={() => reset()}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try Again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">
              <Home className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Return Home
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
