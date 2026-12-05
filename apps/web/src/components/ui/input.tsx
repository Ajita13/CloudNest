import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, label, error, hint, leftIcon, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-msg`;

    return (
      <div className="w-full space-y-1.5">
        {label ? (
          <label htmlFor={inputId} className="block text-xs font-semibold text-foreground">
            {label}
          </label>
        ) : null}

        <div className="relative flex items-center">
          {leftIcon ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 flex items-center text-muted-foreground"
            >
              {leftIcon}
            </span>
          ) : null}

          <input
            id={inputId}
            type={type}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error || hint ? messageId : undefined}
            className={cn(
              'flex h-10 w-full rounded-[10px] border border-input bg-white px-4 py-2 text-sm text-foreground transition-colors placeholder:text-[#888888] focus-visible:border-[#E5142B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]/35 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2A2A30] dark:bg-[#08080A] dark:text-white',
              leftIcon && 'pl-10',
              error && 'border-[#E5142B] focus-visible:ring-[#E5142B]',
              className,
            )}
            ref={ref}
            {...props}
          />
        </div>

        {error ? (
          <p id={messageId} role="alert" className="text-xs font-medium text-[#E5142B]">
            {error}
          </p>
        ) : hint ? (
          <p id={messageId} className="text-xs text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
Input.displayName = 'Input';
