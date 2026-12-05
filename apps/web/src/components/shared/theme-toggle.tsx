'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { useMounted } from '@/hooks/use-mounted';
import { cn } from '@/lib/utils/cn';

/** Accessible light/dark mode toggle backed by next-themes, defaulting to light mode. */
export function ThemeToggle({ onDarkChrome = false }: { onDarkChrome?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();

  const isDark = mounted ? resolvedTheme === 'dark' : false;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        onDarkChrome ? 'border-[#2A2A30] bg-[#101014] text-white hover:bg-[#1A1A20]' : '',
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#E5142B]" />
      ) : (
        <Moon className="h-4 w-4 text-[#E5142B]" />
      )}
    </Button>
  );
}
