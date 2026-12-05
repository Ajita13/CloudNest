'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowLeft, Lock, Mail, User as UserIcon } from 'lucide-react';
import { z } from 'zod';
import { Logo } from '@/components/shared/logo';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/use-auth';

const emailAuthSchema = z.object({
  name: z.string().trim().max(100).optional(),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type AuthMode = 'signin' | 'signup';

export interface AuthScreenProps {
  defaultMode?: AuthMode;
  variant?: 'login' | 'register';
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function GithubIcon() {
  return (
    <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function getSafeRedirect(target: string | null): string {
  if (!target || !target.startsWith('/') || target.startsWith('//')) {
    return '/dashboard';
  }
  return target;
}

function AuthScreenContent({ defaultMode = 'signin', variant = 'login' }: AuthScreenProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = getSafeRedirect(searchParams.get('redirect'));
  const queryMode = searchParams.get('mode');
  const resolvedInitialMode: AuthMode =
    queryMode === 'signup' ? 'signup' : queryMode === 'signin' ? 'signin' : defaultMode;

  const {
    user,
    loading,
    actionLoading,
    isConfigured,
    signInWithGoogle,
    signInWithGithub,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(resolvedInitialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    name?: string;
  }>({});
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | undefined>(undefined);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    setMode(resolvedInitialMode);
    setFieldErrors({});
  }, [resolvedInitialMode]);

  useEffect(() => {
    if (!loading && user) {
      router.replace(redirectPath);
    }
  }, [loading, user, router, redirectPath]);

  const handleGoogleSignIn = async () => {
    const ok = await signInWithGoogle();
    if (ok) {
      router.replace(redirectPath);
      router.refresh();
    }
  };

  const handleGithubSignIn = async () => {
    const ok = await signInWithGithub();
    if (ok) {
      router.replace(redirectPath);
      router.refresh();
    }
  };

  const handleResetSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResetError(undefined);
    const check = z
      .string()
      .trim()
      .email('Please enter a valid email address')
      .safeParse(resetEmail);
    if (!check.success) {
      setResetError(check.error.issues[0]?.message ?? 'Invalid email');
      return;
    }
    const ok = await sendPasswordReset(check.data);
    if (ok) {
      setResetSent(true);
    }
  };

  const handleEmailSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});

    const parsed = emailAuthSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string; name?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'email' || key === 'password' || key === 'name') {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    if (mode === 'signup' && name.trim().length < 2) {
      setFieldErrors({ name: 'Please enter your full name (at least 2 characters)' });
      return;
    }

    const ok =
      mode === 'signin'
        ? await signInWithEmail(parsed.data.email, parsed.data.password)
        : await signUpWithEmail(name.trim(), parsed.data.email, parsed.data.password);

    if (ok) {
      router.replace(redirectPath);
      router.refresh();
    }
  };

  const isRegisterPage = variant === 'register';

  return (
    <div className="dark auth-backdrop flex min-h-screen flex-col justify-between p-4 sm:p-8">
      <header className="mx-auto flex w-full max-w-[470px] items-center justify-between py-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-[10px] px-2 py-1 text-xs font-semibold text-[#888888] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
          Back to home
        </Link>
        <Link href="/" aria-label="CloudNest Home">
          <Logo size="sm" textTone="light" />
        </Link>
      </header>

      <main className="mx-auto my-auto w-full max-w-[470px] py-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="auth-glow-frame"
        >
          <div className="rounded-[21px] border border-[#2A2A30] bg-[#101014] p-6 text-white sm:p-8">
            <div className="mb-6 space-y-1.5 text-center">
              <div className="mb-3 flex justify-center">
                <Logo size="md" showText={false} textTone="light" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {mode === 'signup' ? 'Create your CloudNest account' : 'Welcome to CloudNest'}
              </h1>
              <p className="text-sm text-[#888888]">
                {mode === 'signup'
                  ? 'Start with Google or create an account with your email and password.'
                  : 'Sign in with Google or email to access your cloud workspace.'}
              </p>
            </div>

            <div className="space-y-5">
              {!isConfigured ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-[12px] border border-[#E5142B]/40 bg-[#E5142B]/10 p-3.5 text-xs text-white"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]"
                    aria-hidden="true"
                  />
                  <span>
                    Firebase client keys are not configured yet. Copy{' '}
                    <code>apps/web/.env.example</code> to <code>.env.local</code> to enable live
                    Google &amp; Email sign-in.
                  </span>
                </div>
              ) : null}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full border-[#2A2A30] bg-[#08080A] font-semibold text-white hover:border-[#E5142B] hover:bg-[#16161C]"
                  loading={actionLoading}
                  disabled={loading}
                  onClick={() => void handleGoogleSignIn()}
                >
                  <GoogleIcon />
                  Continue with Google
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full border-[#2A2A30] bg-[#08080A] font-semibold text-white hover:border-[#E5142B] hover:bg-[#16161C]"
                  loading={actionLoading}
                  disabled={loading}
                  onClick={() => void handleGithubSignIn()}
                >
                  <GithubIcon />
                  Continue with GitHub
                </Button>
              </div>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#2A2A30]" />
                <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#888888]">
                  or with email
                </span>
                <div className="flex-grow border-t border-[#2A2A30]" />
              </div>

              <Tabs
                value={mode}
                onValueChange={(value) => {
                  setMode(value === 'signup' ? 'signup' : 'signin');
                  setFieldErrors({});
                }}
              >
                <TabsList className="grid w-full grid-cols-2 border-[#2A2A30] bg-[#08080A]">
                  <TabsTrigger
                    value="signin"
                    className="text-[#888888] data-[state=active]:bg-[#E5142B] data-[state=active]:text-white"
                  >
                    Sign In
                  </TabsTrigger>
                  <TabsTrigger
                    value="signup"
                    className="text-[#888888] data-[state=active]:bg-[#E5142B] data-[state=active]:text-white"
                  >
                    Create Account
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5" noValidate>
                {mode === 'signup' ? (
                  <Input
                    label="Full Name"
                    type="text"
                    autoComplete="name"
                    placeholder="Krish Sharma"
                    leftIcon={<UserIcon className="h-4 w-4 text-[#E5142B]" />}
                    value={name}
                    error={fieldErrors.name}
                    onChange={(e) => setName(e.target.value)}
                    className="border-[#2A2A30] bg-[#08080A] text-white placeholder:text-[#888888]"
                  />
                ) : null}

                <Input
                  label="Email Address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  leftIcon={<Mail className="h-4 w-4 text-[#E5142B]" />}
                  value={email}
                  error={fieldErrors.email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-[#2A2A30] bg-[#08080A] text-white placeholder:text-[#888888]"
                />

                <Input
                  label="Password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  leftIcon={<Lock className="h-4 w-4 text-[#E5142B]" />}
                  value={password}
                  error={fieldErrors.password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="border-[#2A2A30] bg-[#08080A] text-white placeholder:text-[#888888]"
                />

                {mode === 'signin' ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setResetError(undefined);
                        setResetSent(false);
                        setResetOpen(true);
                      }}
                      className="text-xs font-medium text-[#E5142B] transition-colors hover:text-[#C20F23] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5142B]"
                    >
                      Forgot password?
                    </button>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  variant="default"
                  size="lg"
                  className="mt-2 w-full"
                  loading={actionLoading}
                  disabled={loading}
                >
                  {mode === 'signin' ? 'Sign In with Email' : 'Create CloudNest Account'}
                </Button>
              </form>

              <p className="pt-1 text-center text-xs text-[#888888]">
                {isRegisterPage ? (
                  <>
                    Already have an account?{' '}
                    <Link
                      href="/login"
                      className="font-semibold text-[#E5142B] transition-colors hover:text-[#C20F23] hover:underline"
                    >
                      Sign in
                    </Link>
                  </>
                ) : (
                  <>
                    Don&apos;t have an account?{' '}
                    <Link
                      href="/register"
                      className="font-semibold text-[#E5142B] transition-colors hover:text-[#C20F23] hover:underline"
                    >
                      Create account
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="py-2 text-center text-xs text-[#888888]">
        Protected by Firebase Auth &amp; Edge session verification.
      </footer>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="dark max-w-md border-[#2A2A30] bg-[#101014] text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Reset your password</DialogTitle>
            <DialogDescription className="text-[#888888]">
              Enter your account email and Firebase Authentication will send a password reset link.
            </DialogDescription>
          </DialogHeader>

          {resetSent ? (
            <div className="space-y-4">
              <p className="rounded-[10px] border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                Reset email sent to <strong className="text-white">{resetEmail}</strong>. Check your
                inbox and spam folder, then sign in with your new password.
              </p>
              <Button type="button" className="w-full" onClick={() => setResetOpen(false)}>
                Back to Sign In
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleResetSubmit(e)} className="space-y-4" noValidate>
              <Input
                label="Email Address"
                type="email"
                placeholder="you@example.com"
                leftIcon={<Mail className="h-4 w-4 text-[#E5142B]" />}
                value={resetEmail}
                error={resetError}
                onChange={(e) => setResetEmail(e.target.value)}
                className="border-[#2A2A30] bg-[#08080A] text-white placeholder:text-[#888888]"
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="border-[#2A2A30] bg-[#08080A] text-white hover:bg-[#18181E]"
                  onClick={() => setResetOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={actionLoading}>
                  Send Reset Link
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function AuthScreen({ defaultMode = 'signin', variant = 'login' }: AuthScreenProps) {
  return (
    <Suspense
      fallback={
        <div className="auth-backdrop flex min-h-screen items-center justify-center p-6">
          <div className="w-full max-w-[470px] rounded-[24px] border border-[#2A2A30] bg-[#101014] p-8 text-center text-sm text-[#888888]">
            Loading authentication...
          </div>
        </div>
      }
    >
      <AuthScreenContent defaultMode={defaultMode} variant={variant} />
    </Suspense>
  );
}
