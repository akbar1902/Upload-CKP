"use client";

import * as React from 'react';
import { Sidebar } from '@/components/layout/sidebar';

/**
 * Shell aplikasi Tactile Studio (selaras keluarga Otomasi BRS, Podes, & KCDA):
 * kanvas abu-kertas / arang hangat dengan sidebar kiri mengambang bersudut 20px.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="sikap-shell">
      <Sidebar />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
