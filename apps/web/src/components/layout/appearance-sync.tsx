'use client';

import { useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import type { UserDoc } from '@/lib/schemas/firestore';

export function applyAccentColorCssVars(_accent: UserDoc['accentColor']) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // Preserve CloudNest primary red theme tokens from globals.css
  root.style.removeProperty('--primary');
  root.style.removeProperty('--accent');
  root.style.removeProperty('--ring');
}

/** Keeps CloudNest global red/black theme variables synchronized across sessions. */
export function AppearanceSync({ initialAccent }: { initialAccent: UserDoc['accentColor'] }) {
  const { user } = useAuth();
  const activeAccent = user?.accentColor ?? initialAccent ?? 'blue';

  useEffect(() => {
    applyAccentColorCssVars(activeAccent);
  }, [activeAccent]);

  return null;
}
