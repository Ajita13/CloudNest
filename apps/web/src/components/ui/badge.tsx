import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'border-[#E5142B]/25 bg-[#E5142B]/10 text-[#E5142B]',
        gradient: 'border-transparent bg-[#E5142B] text-white shadow-glow-sm',
        secondary:
          'border-[#EEEEEE] bg-[#F6F6F7] text-[#111111] dark:border-[#2A2A30] dark:bg-[#1A1A20] dark:text-white',
        success: 'border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        warning:
          'border-[#888888]/30 bg-[#888888]/10 text-[#111111] dark:border-[#2A2A30] dark:bg-[#1A1A20] dark:text-[#CCCCCC]',
        destructive: 'border-[#E5142B]/35 bg-[#E5142B]/15 text-[#E5142B]',
        outline: 'border-border text-muted-foreground dark:border-[#2A2A30]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
