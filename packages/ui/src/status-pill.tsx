import type { ReactNode } from 'react';

export interface StatusPillProps {
  label: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  icon?: ReactNode;
}

const TONE_MAP: Record<NonNullable<StatusPillProps['tone']>, string> = {
  info: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  danger: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

export function StatusPill({ label, tone = 'info', icon }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${TONE_MAP[tone]}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}
