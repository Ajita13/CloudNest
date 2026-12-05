'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
  type AuthProvider as FirebaseAuthProvider,
  type User as FirebaseUser,
} from 'firebase/auth';
import { isFirebaseClientConfigured } from '@/lib/env';
import { getAuthErrorMessage } from '@/lib/firebase/auth-errors';
import {
  createGithubAuthProvider,
  createGoogleAuthProvider,
  getFirebaseClientAuth,
} from '@/lib/firebase/client';
import type { UserDoc } from '@/lib/schemas/firestore';
import { useToast } from '@/hooks/use-toast';

export interface AuthContextValue {
  user: UserDoc | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  actionLoading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<boolean>;
  signInWithGithub: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function exchangeIdTokenForSession(idToken: string, displayName?: string): Promise<UserDoc> {
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      ...(displayName?.trim() ? { displayName: displayName.trim() } : {}),
    }),
  });

  const data = (await response.json()) as { user?: UserDoc; error?: string };
  if (!response.ok || !data.user) {
    throw new Error(data.error ?? 'Failed to establish server session.');
  }

  return data.user;
}

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const router = useRouter();
  const toast = useToast();
  const [user, setUser] = useState<UserDoc | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const explicitAuthInFlightRef = useRef(false);

  const isConfigured = isFirebaseClientConfigured();

  const refreshUser = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      if (response.ok) {
        const data = (await response.json()) as { user: UserDoc };
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false);
      return;
    }

    const auth = getFirebaseClientAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    void setPersistence(auth, browserLocalPersistence).catch(() => undefined);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (explicitAuthInFlightRef.current) {
        return;
      }

      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const meRes = await fetch('/api/auth/me', { cache: 'no-store' });
        if (explicitAuthInFlightRef.current) {
          return;
        }
        if (meRes.ok) {
          const data = (await meRes.json()) as { user: UserDoc };
          setUser(data.user);
        } else {
          const idToken = await fbUser.getIdToken();
          if (explicitAuthInFlightRef.current) {
            return;
          }
          const syncedUser = await exchangeIdTokenForSession(idToken);
          if (!explicitAuthInFlightRef.current) {
            setUser(syncedUser);
          }
        }
      } catch {
        if (!explicitAuthInFlightRef.current) {
          setUser(null);
        }
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [isConfigured]);

  const signInWithProviderPopup = useCallback(
    async (providerFactory: () => FirebaseAuthProvider): Promise<boolean> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        toast.error('Firebase client keys are missing in .env.local.');
        return false;
      }

      explicitAuthInFlightRef.current = true;
      setActionLoading(true);
      try {
        await setPersistence(auth, browserLocalPersistence);
        const credential = await signInWithPopup(auth, providerFactory());
        const idToken = await credential.user.getIdToken(true);
        const syncedUser = await exchangeIdTokenForSession(idToken);
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        toast.success(`Welcome back, ${syncedUser.name}!`);
        return true;
      } catch (error: unknown) {
        toast.error(getAuthErrorMessage(error));
        return false;
      } finally {
        explicitAuthInFlightRef.current = false;
        setActionLoading(false);
      }
    },
    [toast],
  );

  const signInWithGoogle = useCallback(
    () => signInWithProviderPopup(createGoogleAuthProvider),
    [signInWithProviderPopup],
  );

  const signInWithGithub = useCallback(
    () => signInWithProviderPopup(createGithubAuthProvider),
    [signInWithProviderPopup],
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        toast.error('Firebase client keys are missing in .env.local.');
        return false;
      }

      setActionLoading(true);
      try {
        await sendPasswordResetEmail(auth, email.trim());
        toast.success('Password reset link sent! Check your inbox and spam folder.');
        return true;
      } catch (error: unknown) {
        toast.error(getAuthErrorMessage(error));
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [toast],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<boolean> => {
      const auth = getFirebaseClientAuth();
      const currentUser = auth?.currentUser;
      if (!auth || !currentUser || !currentUser.email) {
        toast.error('Please sign in again before changing your password.');
        return false;
      }

      setActionLoading(true);
      try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, credential);
        await updatePassword(currentUser, newPassword);
        toast.success('Password updated successfully.');
        return true;
      } catch (error: unknown) {
        toast.error(getAuthErrorMessage(error));
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [toast],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        toast.error('Firebase client keys are missing in .env.local.');
        return false;
      }

      explicitAuthInFlightRef.current = true;
      setActionLoading(true);
      try {
        await setPersistence(auth, browserLocalPersistence);
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const idToken = await credential.user.getIdToken(true);
        const syncedUser = await exchangeIdTokenForSession(idToken);
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        toast.success(`Signed in as ${syncedUser.name}`);
        return true;
      } catch (error: unknown) {
        toast.error(getAuthErrorMessage(error));
        return false;
      } finally {
        explicitAuthInFlightRef.current = false;
        setActionLoading(false);
      }
    },
    [toast],
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<boolean> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        toast.error('Firebase client keys are missing in .env.local.');
        return false;
      }

      explicitAuthInFlightRef.current = true;
      setActionLoading(true);
      try {
        await setPersistence(auth, browserLocalPersistence);
        const trimmedName = name.trim();
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (trimmedName) {
          await updateProfile(credential.user, { displayName: trimmedName });
        }
        const idToken = await credential.user.getIdToken(true);
        const syncedUser = await exchangeIdTokenForSession(idToken, trimmedName || undefined);
        setFirebaseUser(credential.user);
        setUser(syncedUser);
        toast.success('Account created! Welcome to CloudNest.');
        return true;
      } catch (error: unknown) {
        toast.error(getAuthErrorMessage(error));
        return false;
      } finally {
        explicitAuthInFlightRef.current = false;
        setActionLoading(false);
      }
    },
    [toast],
  );

  const signOut = useCallback(async (): Promise<void> => {
    explicitAuthInFlightRef.current = true;
    setActionLoading(true);
    try {
      await fetch('/api/auth/session', { method: 'DELETE' });
      const auth = getFirebaseClientAuth();
      if (auth) {
        await firebaseSignOut(auth);
      }
      setUser(null);
      setFirebaseUser(null);
      toast.info('Signed out cleanly.');
      router.push('/login');
      router.refresh();
    } catch (error: unknown) {
      toast.error(getAuthErrorMessage(error));
    } finally {
      explicitAuthInFlightRef.current = false;
      setActionLoading(false);
    }
  }, [router, toast]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      firebaseUser,
      loading,
      actionLoading,
      isConfigured,
      signInWithGoogle,
      signInWithGithub,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      signOut,
      refreshUser,
    }),
    [
      user,
      firebaseUser,
      loading,
      actionLoading,
      isConfigured,
      signInWithGoogle,
      signInWithGithub,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      signOut,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
