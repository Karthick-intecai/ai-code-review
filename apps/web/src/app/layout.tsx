import type { Metadata } from 'next';
import '@fruit-labs/design/tokens.css';
import '@fruit-labs/design/styles.css';
import './globals.css';
import { Providers } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'DiffGuard — AI Code Review Dashboard',
  description: 'Connect GitHub repositories, run Grok-powered AI pull request reviews, and approve comments before posting.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

