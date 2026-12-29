"use client";

import * as React from 'react';
import { usePathname } from 'next/navigation';

const ROUTE_LABELS: Record<string, string> = {
  '/admin': 'Monitoring CKP',
  '/admin/pegawai': 'Kepegawaian',
  '/admin/rk/import': 'Import RK',
  '/admin/rk': 'Rencana Kinerja',
  '/admin/export-penilaian': 'Evaluasi Penilaian',
  '/admin/periode': 'Pengaturan Periode',
  '/admin/logs': 'Log Aktivitas',
  '/admin/monitoring-penilaian': 'Monitoring Penilaian',
  '/monitoring': 'Monitoring CKP',
  '/pegawai/buat-ckp': 'Buat CKP',
  '/pegawai/upload': 'Upload CKP',
  '/pegawai/evaluasi-penilaian': 'Evaluasi Penilaian',
  '/pegawai/integrasi': 'Automate CKP',
  '/pegawai/integrasi/pair': 'Hubungkan SIKAP Extension',
  '/pegawai/ckp': 'Detail CKP',
  '/pegawai': 'Dashboard',
  '/ketua_tim/rk': 'Rincian RK',
  '/ketua_tim': 'Dashboard',
  '/penilaian': 'Penilaian',
  '/pimpinan/pegawai': 'Data Pegawai',
  '/pimpinan/approval': 'Persetujuan',
  '/pimpinan/monitoring-penilaian': 'Monitoring Penilaian',
  '/pimpinan': 'Dashboard',
  '/rencana_kinerja': 'Rencana Kinerja',
  '/analitik': 'Analitik',
};

function labelFor(path: string): string {
  if (ROUTE_LABELS[path]) return ROUTE_LABELS[path];
  let best = '';
  for (const key of Object.keys(ROUTE_LABELS)) {
    if (path.startsWith(key) && key.length > best.length) best = key;
  }
  return best ? ROUTE_LABELS[best] : 'Halaman';
}

/**
 * Indikator navigasi tertunda (>=300ms):
 * Sesuai gerbang loading design-taste, pindah halaman yang cepat (<300ms)
 * tidak pernah memunculkan loader atau kabut pengganggu.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [pending, setPending] = React.useState<string | null>(null);
  const [leaving, setLeaving] = React.useState(false);
  const pendingRef = React.useRef<string | null>(null);
  const delayRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (delayRef.current) {
      clearTimeout(delayRef.current);
      delayRef.current = null;
    }
    if (!pendingRef.current) return;
    setLeaving(true);
    const timer = setTimeout(() => {
      pendingRef.current = null;
      setPending(null);
      setLeaving(false);
    }, 150);
    return () => clearTimeout(timer);
  }, [pathname]);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const a = (e.target as HTMLElement | null)?.closest?.('a') as HTMLAnchorElement | null;
      if (!a) return;

      const href = a.getAttribute('href') || '';
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        a.target === '_blank' ||
        a.hasAttribute('download')
      ) {
        return;
      }

      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      const nextLabel = labelFor(url.pathname);
      if (delayRef.current) clearTimeout(delayRef.current);
      if (safetyRef.current) clearTimeout(safetyRef.current);

      delayRef.current = setTimeout(() => {
        pendingRef.current = nextLabel;
        setLeaving(false);
        setPending(nextLabel);
      }, 300);

      safetyRef.current = setTimeout(() => {
        if (delayRef.current) clearTimeout(delayRef.current);
        pendingRef.current = null;
        setPending(null);
        setLeaving(false);
      }, 8000);
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  React.useEffect(
    () => () => {
      if (delayRef.current) clearTimeout(delayRef.current);
      if (safetyRef.current) clearTimeout(safetyRef.current);
    },
    []
  );

  return (
    <>
      {children}

      {pending && (
        <div
          className={`fixed top-3 right-5 z-[500] pointer-events-none ${leaving ? 'sikap-pop-out' : 'sikap-pop-in'}`}
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div
            className="inline-flex items-center gap-2 rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium"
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
            <span>Memuat {pending}…</span>
          </div>
        </div>
      )}
    </>
  );
}
