'use client';

import { useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { ACCENT_COLOR_PRESETS } from '@/lib/constants/plans';
import type { UserDoc } from '@/lib/schemas/firestore';

export function applyAccentColorCssVars(accent: UserDoc['accentColor']) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset = ACCENT_COLOR_PRESETS[accent];
  if (!preset || accent === 'rose') {
    root.style.removeProperty('--primary');
    root.style.removeProperty('--accent');
    root.style.removeProperty('--ring');
    return;
  }
  root.style.setProperty('--primary', preset.primaryHsl);
  root.style.setProperty('--accent', preset.accentHsl);
  root.style.setProperty('--ring', preset.ringHsl);
}

/** Keeps CloudNest global theme accent CSS variables synchronized across sessions. */
export function AppearanceSync({ initialAccent }: { initialAccent: UserDoc['accentColor'] }) {
  const { user } = useAuth();
  const activeAccent = user?.accentColor ?? initialAccent ?? 'rose';

  useEffect(() => {
    applyAccentColorCssVars(activeAccent);
  }, [activeAccent]);

  return null;
}
