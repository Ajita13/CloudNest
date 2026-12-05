import Link from 'next/link';
import { ArrowLeft, Compass, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-lg rounded-[14px] border border-border bg-card p-8 text-center shadow-card">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[12px] border border-[#E5142B]/30 bg-[#E5142B]/10 text-[#E5142B]">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#E5142B]">
          404 &bull; Route Not Found
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground">
          Lost in the cloud
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The CloudNest page or resource you requested does not exist or has been moved.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button asChild variant="outline">
            <Link href="/">
              <ArrowLeft className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Back to Home
            </Link>
          </Button>
          <Button asChild variant="default">
            <Link href="/dashboard">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Open Dashboard
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
