'use client';

import { useAuthContext, type AuthContextValue } from '@/components/providers/auth-provider';

/** Accesses the current CloudNest user, session state, and Firebase auth actions. */
export function useAuth(): AuthContextValue {
  return useAuthContext();
}
