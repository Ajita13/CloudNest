import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-[#E5142B] font-bold text-white shadow-glow-sm hover:bg-[#C20F23] active:scale-[0.99]',
        gradient:
          'bg-[#E5142B] font-bold text-white shadow-glow-sm hover:bg-[#C20F23] active:scale-[0.99]',
        secondary:
          'border border-border bg-card text-foreground hover:bg-secondary dark:border-[#2A2A30] dark:bg-[#101014] dark:hover:bg-[#1A1A20]',
        glass:
          'border border-border bg-card text-foreground hover:bg-secondary dark:border-[#2A2A30] dark:bg-[#101014] dark:hover:bg-[#1A1A20]',
        outline:
          'border border-border bg-transparent text-foreground hover:bg-secondary dark:border-[#2A2A30] dark:hover:bg-[#1A1A20]',
        ghost:
          'text-muted-foreground hover:bg-secondary hover:text-foreground dark:hover:bg-white/5 dark:hover:text-white',
        destructive:
          'border border-[#C20F23] bg-[#E5142B] font-bold text-white hover:bg-[#C20F23] active:scale-[0.99]',
      },
      size: {
        default: 'h-10 px-5 py-2',
        sm: 'h-9 rounded-[10px] px-3.5 text-xs',
        lg: 'h-11 rounded-[10px] px-7 text-base',
        icon: 'h-10 w-10 rounded-[10px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
    ref,
  ) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
