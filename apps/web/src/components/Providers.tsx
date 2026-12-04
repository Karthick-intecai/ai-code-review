'use client';

import * as React from 'react';
import { ThemeProvider, Toaster } from '@fruit-labs/design';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme="system">
      {children}
      <Toaster />
    </ThemeProvider>
  );
}
