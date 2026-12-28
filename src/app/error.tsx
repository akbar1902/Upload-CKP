'use client';

import React from 'react';
import { SikapIcon } from '@/components/ui/sikap-icon';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error('[App Error]', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-[16px] p-8 text-center"
        style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
      >
        <div
          className="w-11 h-11 mx-auto mb-4 rounded-[12px] flex items-center justify-center"
          style={{ background: 'var(--bahaya-lembut)', color: 'var(--bahaya-tinta)' }}
          aria-hidden="true"
        >
          <SikapIcon name="warning" size={20} />
        </div>

        <h1 className="text-[17px] font-semibold mb-1.5" style={{ color: 'var(--tinta)' }}>
          Terjadi kesalahan
        </h1>
        <p className="text-[13.5px] mb-5 leading-relaxed" style={{ color: 'var(--sekunder)' }}>
          Halaman ini gagal dimuat. Coba lagi atau muat ulang halaman.
        </p>

        {error?.message && (
          <details className="mb-5 text-left">
            <summary className="text-[12.5px] cursor-pointer" style={{ color: 'var(--redup)' }}>
              Detail teknis
            </summary>
            <pre
              className="mono mt-2 p-3 rounded-[10px] text-[12px] overflow-auto"
              style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
            >
              {error.message}
              {error.digest ? `\n\ndigest: ${error.digest}` : ''}
            </pre>
          </details>
        )}

        <div className="flex items-center justify-center gap-2.5">
          <button type="button" onClick={reset} className="btn-primary">
            <SikapIcon name="refresh" size={15} />
            <span>Coba lagi</span>
          </button>
          <button type="button" onClick={() => window.location.reload()} className="btn-secondary">
            Muat ulang
          </button>
        </div>
      </div>
    </div>
  );
}
