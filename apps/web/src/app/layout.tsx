import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { getClientEnv } from '@/lib/env';
import './globals.css';

const env = getClientEnv();

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0B0B0E' },
    { media: '(prefers-color-scheme: light)', color: '#F6F6F7' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_APP_URL),
  title: {
    default: 'CloudNest — Build. Deploy. Own your cloud.',
    template: '%s | CloudNest',
  },
  description:
    'Personal Cloud Website Builder & Deployment Platform. Sign in with Google, design from templates or a visual builder, import ZIP/GitHub repos, and deploy instantly to https://<slug>.cloudnest.app.',
  keywords: [
    'CloudNest',
    'website builder',
    'cloud deployment',
    'static hosting',
    'Next.js',
    'Firebase',
    'visual builder',
  ],
  authors: [{ name: 'CloudNest' }],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    siteName: 'CloudNest',
    title: 'CloudNest — Build. Deploy. Own your cloud.',
    description:
      'Build websites visually, from templates, or via ZIP & GitHub imports—and deploy to your own cloud URL in seconds.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CloudNest — Build. Deploy. Own your cloud.',
    description:
      'Personal Cloud Website Builder & Deployment Platform powered by Next.js and Firebase.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
