import * as React from 'react';
import { cn } from '@/lib/utils/cn';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  /** Controls the color of "Nest": 'light' = white (on black/dark headers), 'dark' = #111111, 'auto' = foreground. */
  textTone?: 'auto' | 'light' | 'dark';
  className?: string;
}

const sizeMap = {
  sm: { box: 'h-8 w-8 rounded-[10px]', svg: 'h-4 w-4', title: 'text-base' },
  md: { box: 'h-10 w-10 rounded-[12px]', svg: 'h-5 w-5', title: 'text-lg' },
  lg: { box: 'h-12 w-12 rounded-[14px]', svg: 'h-6 w-6', title: 'text-xl' },
};

/** CloudNest brand mark: red cloud + woven nest silhouette with "Cloud" in #E5142B and "Nest" in white/black. */
export function Logo({
  size = 'md',
  showText = true,
  subtitle,
  textTone = 'auto',
  className,
}: LogoProps) {
  const dims = sizeMap[size];
  const nestColor =
    textTone === 'light'
      ? 'text-white'
      : textTone === 'dark'
        ? 'text-[#111111]'
        : 'text-foreground';

  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'relative flex shrink-0 items-center justify-center rounded-[10px] border border-[#E5142B]/30 bg-[#E5142B]/15 text-[#E5142B]',
          dims.box,
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={dims.svg}
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M7.5 13.5H16.8C18.57 13.5 20 12.07 20 10.3C20 8.63 18.72 7.26 17.08 7.11C16.47 4.74 14.32 3 11.75 3C8.71 3 6.25 5.46 6.25 8.5C6.25 8.71 6.26 8.91 6.29 9.11C4.98 9.48 4 10.69 4 12.12C4 12.88 4.62 13.5 5.38 13.5H7.5Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 16.4C7.4 17.8 9.6 18.5 12 18.5C14.4 18.5 16.6 17.8 18.5 16.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M7.5 19.4C8.9 20.1 10.4 20.5 12 20.5C13.6 20.5 15.1 20.1 16.5 19.4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {showText ? (
        <div className="leading-tight">
          <span className={cn('font-display font-bold tracking-tight', dims.title)}>
            <span className="text-[#E5142B]">Cloud</span>
            <span className={nestColor}>Nest</span>
          </span>
          {subtitle ? <p className="text-[11px] font-medium text-[#888888]">{subtitle}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
