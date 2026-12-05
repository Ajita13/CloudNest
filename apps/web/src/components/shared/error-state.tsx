'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils/cn';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

/** Accessible error card with clear label, icon, and optional retry handler. */
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <Card
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center border-[#E5142B]/35 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#E5142B]/30 bg-[#E5142B]/10 text-[#E5142B]">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="font-display text-base font-bold text-foreground">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry} className="mt-5">
          <RotateCcw className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </Card>
  );
}
