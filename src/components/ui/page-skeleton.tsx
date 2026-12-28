import React from 'react';

export function PageSkeleton({
  variant = 'dashboard',
}: {
  variant?: 'dashboard' | 'table' | 'form';
}) {
  return (
    <div className="px-5 sm:px-6 lg:px-8 py-6 max-w-7xl mx-auto space-y-5" aria-busy="true" aria-live="polite">
      <div className="space-y-2">
        <div className="h-6 w-48 skeleton rounded-[8px]" />
        <div className="h-3.5 w-72 skeleton rounded-[6px]" />
      </div>

      {variant === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 skeleton rounded-[16px]" />
            ))}
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 skeleton rounded-[16px]" />
            ))}
          </div>
        </>
      )}

      {variant === 'table' && (
        <>
          <div className="h-9 skeleton rounded-[10px]" />
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 skeleton rounded-[10px]" />
            ))}
          </div>
        </>
      )}

      {variant === 'form' && (
        <>
          <div className="h-36 skeleton rounded-[16px]" />
          <div className="h-52 skeleton rounded-[16px]" />
          <div className="h-9 w-40 skeleton rounded-[10px]" />
        </>
      )}

      <span className="sr-only">Memuat halaman…</span>
    </div>
  );
}
