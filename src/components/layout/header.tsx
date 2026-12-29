"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Route } from 'next';
import { useAuth } from '@/hooks/use-auth';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { NotificationBell } from '@/components/layout/notification-bell';
import { PwaInstallButton } from '@/components/layout/pwa-install-button';
import { useCommandPalette } from '@/components/layout/command-palette';

interface BreadcrumbConfig {
  crumbs: { label: string; href?: string }[];
  title: string;
}

function getBreadcrumbConfig(pathname: string, isPimpinan: boolean, role?: string): BreadcrumbConfig {
  const dashboardHref = role === 'admin'
    ? '/admin'
    : isPimpinan
      ? '/pimpinan'
      : role === 'ketua_tim'
        ? '/ketua_tim'
        : '/pegawai';

  if (pathname === '/pegawai') {
    return { crumbs: [{ label: 'Dashboard' }], title: 'Dashboard' };
  }
  if (pathname === '/pegawai/buat-ckp') {
    return { crumbs: [{ label: 'Dashboard', href: '/pegawai' }, { label: 'Buat CKP' }], title: 'Buat CKP' };
  }
  if (pathname === '/pegawai/upload') {
    return { crumbs: [{ label: 'Dashboard', href: '/pegawai' }, { label: 'Upload CKP' }], title: 'Upload CKP' };
  }
  if (pathname.startsWith('/pegawai/integrasi/pair/')) {
    return {
      crumbs: [
        { label: 'Dashboard', href: '/pegawai' },
        { label: 'Automate CKP', href: '/pegawai/integrasi' },
        { label: 'Hubungkan' },
      ],
      title: 'Hubungkan SIKAP Extension',
    };
  }
  if (pathname.startsWith('/pegawai/integrasi')) {
    return { crumbs: [{ label: 'Dashboard', href: '/pegawai' }, { label: 'Automate CKP' }], title: 'Automate CKP' };
  }
  if (pathname === '/pimpinan') {
    return { crumbs: [{ label: 'Dashboard' }], title: 'Dashboard Pimpinan' };
  }
  if (pathname === '/ketua_tim') {
    return { crumbs: [{ label: 'Dashboard' }], title: 'Dashboard Ketua Tim' };
  }
  if (pathname === '/pimpinan/pegawai') {
    return { crumbs: [{ label: 'Dashboard', href: '/pimpinan' }, { label: 'Data Pegawai' }], title: 'Data Pegawai' };
  }
  if (pathname.includes('/ckp/') || pathname.includes('/penilaian/')) {
    const base = isPimpinan ? '/pimpinan' : pathname.includes('/penilaian/') ? '/ketua_tim' : '/pegawai';
    return { crumbs: [{ label: 'Dashboard', href: base }, { label: 'Detail CKP' }], title: 'Detail CKP' };
  }
  if (pathname.includes('/pimpinan/pegawai/')) {
    return {
      crumbs: [
        { label: 'Dashboard', href: '/pimpinan' },
        { label: 'Data Pegawai', href: '/pimpinan/pegawai' },
        { label: 'Detail Pegawai' },
      ],
      title: 'Detail Pegawai',
    };
  }
  if (pathname === '/monitoring') {
    return { crumbs: [{ label: 'Dashboard', href: dashboardHref }, { label: 'Monitoring CKP' }], title: 'Monitoring CKP' };
  }
  if (pathname.includes('/monitoring-penilaian')) {
    const base = pathname.includes('/admin') ? '/admin' : '/pimpinan';
    return {
      crumbs: [{ label: 'Dashboard', href: base }, { label: 'Monitoring Penilaian' }],
      title: 'Monitoring Penilaian',
    };
  }
  if (pathname === '/rencana_kinerja') {
    return {
      crumbs: [{ label: 'Dashboard', href: isPimpinan ? '/pimpinan' : '/pegawai' }, { label: 'Rencana Kinerja' }],
      title: 'Rencana Kinerja',
    };
  }
  if (pathname.includes('/export-penilaian') || pathname.includes('/evaluasi-penilaian')) {
    return {
      crumbs: [{ label: 'Dashboard', href: isPimpinan ? '/admin' : '/pegawai' }, { label: 'Evaluasi Penilaian' }],
      title: 'Evaluasi Penilaian',
    };
  }
  if (pathname === '/analitik') {
    return {
      crumbs: [{ label: 'Dashboard', href: isPimpinan ? '/admin' : '/pimpinan' }, { label: 'Analitik' }],
      title: 'Analitik CKP',
    };
  }
  if (pathname === '/admin/pegawai') {
    return { crumbs: [{ label: 'Dashboard', href: '/admin' }, { label: 'Kepegawaian' }], title: 'Kepegawaian' };
  }
  if (pathname === '/admin/periode') {
    return { crumbs: [{ label: 'Dashboard', href: '/admin' }, { label: 'Pengaturan Periode' }], title: 'Pengaturan Periode' };
  }
  if (pathname === '/admin/logs') {
    return { crumbs: [{ label: 'Dashboard', href: '/admin' }, { label: 'Log Aktivitas' }], title: 'Log Aktivitas' };
  }
  if (pathname === '/pimpinan/approval') {
    return { crumbs: [{ label: 'Dashboard', href: '/pimpinan' }, { label: 'Persetujuan Cepat' }], title: 'Persetujuan Cepat' };
  }
  if (pathname === '/admin/rk/import') {
    return {
      crumbs: [
        { label: 'Dashboard', href: '/admin' },
        { label: 'Rencana Kinerja', href: '/admin/rk' },
        { label: 'Import RK' },
      ],
      title: 'Import Rencana Kinerja',
    };
  }
  if (pathname === '/admin/rk') {
    return { crumbs: [{ label: 'Dashboard', href: '/admin' }, { label: 'Rencana Kinerja' }], title: 'Rencana Kinerja' };
  }
  if (pathname.startsWith('/ketua_tim/rk/')) {
    return { crumbs: [{ label: 'Dashboard', href: '/ketua_tim' }, { label: 'Detail RK' }], title: 'Detail Rencana Kinerja' };
  }

  const lastSegment = pathname.split('/').filter(Boolean).pop() ?? 'SIKAP';
  const fallbackTitle = lastSegment
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return { crumbs: [{ label: 'SIKAP' }], title: fallbackTitle };
}

interface HeaderProps {
  onSearch?: (query: string) => void;
  showSearch?: boolean;
  pendingCount?: number;
  onExport?: () => void;
  showExport?: boolean;
}

/**
 * Topbar ruang kerja 1 baris ala BRS/Podes/KCDA:
 * - Tanpa efek kaca blur berat, tanpa duplikasi kartu profil, tanpa jam berjalan
 * - Kiri: jejak breadcrumb + judul halaman 20px semibold
 * - Kanan: aksi kontekstual (Export, Pasang PWA, Cari Ctrl+K di layar sempit, Notifikasi)
 */
export function Header({ onExport, showExport = false }: HeaderProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { open: openCommandPalette } = useCommandPalette();
  const isPimpinan = user?.role === 'pimpinan' || user?.role === 'admin';

  const { crumbs, title } = getBreadcrumbConfig(pathname, isPimpinan, user?.role);

  return (
    <header className="sikap-topbar" role="banner">
      <div className="flex items-center justify-between gap-4 px-5 sm:px-6 lg:px-8 pt-3.5 pb-3">
        {/* Spacer hamburger mobile */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="lg:hidden w-9 flex-shrink-0" aria-hidden="true" />

          <nav className="breadcrumb min-w-0 flex-1 items-center gap-1.5" aria-label="Breadcrumb">
            {crumbs.length > 1 &&
              crumbs.slice(0, -1).map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && (
                    <SikapIcon
                      name="chevronRight"
                      size={12}
                      className="breadcrumb-sep flex-shrink-0 opacity-65"
                    />
                  )}
                  {crumb.href ? (
                    <Link
                      href={crumb.href as Route}
                      prefetch={true}
                      className="text-[13px] font-medium truncate rounded-[6px]"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="text-[13px] font-medium truncate">{crumb.label}</span>
                  )}
                </React.Fragment>
              ))}

            {crumbs.length > 1 && (
              <SikapIcon
                name="chevronRight"
                size={12}
                className="breadcrumb-sep flex-shrink-0 opacity-65"
              />
            )}

            <h1
              className="text-[13px] font-semibold leading-tight truncate min-w-0"
              style={{ color: 'var(--tinta)' }}
            >
              {title}
            </h1>
          </nav>
        </div>

        {/* Aksi kanan ringkas */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {showExport && onExport && (
            <button
              type="button"
              onClick={onExport}
              className="btn-secondary hidden sm:inline-flex"
              aria-label="Export rekap ke Excel"
            >
              <SikapIcon name="download" size={15} />
              <span>Export Excel</span>
            </button>
          )}

          <PwaInstallButton variant="header" />

          {/* Tombol Cari cepat (selalu hadir di mobile & sebagai penanda shortcut di desktop) */}
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden sm:inline-flex items-center gap-2 h-8 px-2.5 rounded-[10px] text-[12.5px] font-medium transition-[background-color,border-color,color] duration-150"
            style={{
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              color: 'var(--sekunder)',
            }}
            aria-label="Buka pencarian cepat (Ctrl+K)"
            title="Cari cepat (Ctrl+K)"
          >
            <SikapIcon name="search" size={14} />
            <span className="hidden md:inline">Cari</span>
            <kbd
              className="mono hidden md:inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium"
              style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)', border: '1px solid var(--garis)' }}
            >
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={openCommandPalette}
            className="tombol-ikon sm:hidden"
            aria-label="Buka pencarian cepat"
          >
            <SikapIcon name="search" size={16} />
          </button>

          <NotificationBell />
        </div>
      </div>
    </header>
  );
}
