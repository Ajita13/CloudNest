'use client';

import * as React from 'react';
import { ThemeProvider as NextThemesProvider, useTheme } from 'next-themes';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/components/providers/auth-provider';
import { TooltipProvider } from '@/components/ui/tooltip';

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme === 'light' ? 'light' : 'dark'}
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        className: 'rounded-2xl border border-border glass-card',
      }}
    />
  );
}

/** Root client providers: next-themes, AuthProvider, Framer Motion, TooltipProvider, and Sonner toasts. */
export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={180}>
          <AuthProvider>
            {children}
            <ThemedToaster />
          </AuthProvider>
        </TooltipProvider>
      </MotionConfig>
    </NextThemesProvider>
  );
}
