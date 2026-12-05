'use client';

interface StorageRingProps {
  usedBytes: number;
  limitBytes: number;
}

/** SVG progress ring visualizing cloud storage consumption against the user's plan quota. */
export function StorageRing({ usedBytes, limitBytes }: StorageRingProps) {
  const pct = limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 100)) : 0;
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div
      className="relative flex h-14 w-14 shrink-0 items-center justify-center"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Storage usage ${pct}%`}
    >
      <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
        <defs>
          <linearGradient id="cloudnest-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E5142B" />
            <stop offset="100%" stopColor="#C20F23" />
          </linearGradient>
        </defs>
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-secondary"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="url(#cloudnest-ring-grad)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold text-foreground">{pct}%</span>
    </div>
  );
}
