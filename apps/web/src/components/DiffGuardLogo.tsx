'use client';

import * as React from 'react';

export function DiffGuardLogo({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        background: 'var(--accent)',
        color: 'var(--on-accent, #ffffff)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: Math.round(size * 0.48),
        letterSpacing: '-0.03em',
        flexShrink: 0,
      }}
    >
      DG
    </span>
  );
}
