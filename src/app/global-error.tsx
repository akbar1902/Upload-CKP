'use client';

import React from 'react';

/**
 * Fallback terakhir bila root layout gagal dirender.
 * Selaras palet Tactile Studio (kanvas #EFEFED, permukaan #FFFFFF, aksen hijau #126B54).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error('[Global Error]', error);
  }, [error]);

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#EFEFED',
          color: '#181816',
          fontFamily: '"DM Sans", "Segoe UI", ui-sans-serif, system-ui, sans-serif',
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 400,
            width: '100%',
            textAlign: 'center',
            background: '#FFFFFF',
            border: '1px solid rgba(24, 24, 22, 0.08)',
            borderRadius: 16,
            padding: 32,
            boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              margin: '0 auto 16px',
              borderRadius: 12,
              background: 'rgba(191, 53, 38, 0.11)',
              color: '#BF3526',
              display: 'grid',
              placeItems: 'center',
            }}
            aria-hidden="true"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M10.1 4.15a2.2 2.2 0 0 1 3.8 0l7.2 12.6A2.2 2.2 0 0 1 19.2 20H4.8a2.2 2.2 0 0 1-1.9-3.25l7.2-12.6ZM12 8.75a1.1 1.1 0 0 0-1.1 1.1v3.3a1.1 1.1 0 1 0 2.2 0v-3.3a1.1 1.1 0 0 0-1.1-1.1Zm0 6.75a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"
              />
            </svg>
          </div>
          <h1 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.015em', margin: '0 0 8px' }}>
            Aplikasi gagal dimuat
          </h1>
          <p style={{ fontSize: 14, color: '#52504B', margin: '0 0 20px', lineHeight: 1.55 }}>
            Terjadi gangguan saat membuka aplikasi. Muat ulang halaman untuk mencoba lagi.
          </p>
          <button
            onClick={reset}
            style={{
              background: '#126B54',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 10,
              height: 38,
              padding: '0 18px',
              fontSize: 13.5,
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Muat ulang halaman
          </button>
        </div>
      </body>
    </html>
  );
}
