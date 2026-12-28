"use client";

import { useDelayedUnmount } from '@/hooks/use-delayed-unmount';

export function FetchingBar({ show }: { show: boolean }) {
  const { mounted, leaving } = useDelayedUnmount(show, 150);

  if (!mounted) return null;

  return (
    <div
      className={`absolute top-0 left-0 right-0 z-30 h-[2px] overflow-hidden ${leaving ? 'sikap-fade-out' : 'sikap-fade-in'}`}
      style={{ background: 'var(--aksen-lembut)' }}
      aria-hidden="true"
    >
      <div
        className="sikap-bar-inner absolute inset-y-0 left-0 w-1/3"
        style={{ background: 'var(--aksen-cerah)' }}
      />
    </div>
  );
}

export function FetchingOverlay({ show, label }: { show: boolean; label?: string }) {
  const { mounted, leaving } = useDelayedUnmount(show, 150);

  if (!mounted) return null;

  return (
    <div
      className={`absolute inset-0 z-20 flex items-start justify-center rounded-[16px] pointer-events-none ${leaving ? 'sikap-fade-out' : 'sikap-fade-in'}`}
      style={{ background: 'var(--overlay-scrim)' }}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className={`mt-8 inline-flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-[13px] font-medium ${leaving ? 'sikap-pop-out' : 'sikap-pop-in'}`}
        style={{
          background: 'var(--permukaan)',
          border: '1px solid var(--garis-kuat)',
          boxShadow: 'var(--bayang-pil)',
          color: 'var(--tinta)',
        }}
      >
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: 'var(--aksen-cerah)' }}
          aria-hidden="true"
        />
        <span>{label || 'Memuat data…'}</span>
      </div>
    </div>
  );
}
