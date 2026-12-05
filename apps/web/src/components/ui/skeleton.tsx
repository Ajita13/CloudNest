import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-2xl bg-gradient-to-r from-muted/60 via-muted to-muted/60 bg-[length:200%_100%]',
        className,
      )}
      {...props}
    />
  );
}
