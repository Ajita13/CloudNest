import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CloudNest — Personal Cloud Website Builder & Deployment Platform',
  description:
    'Build websites visually or with code, deploy in one click, and monitor traffic and uptime in real time.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
