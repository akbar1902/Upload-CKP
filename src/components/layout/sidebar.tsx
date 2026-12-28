"use client";

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { Route } from 'next';
import { useAuth } from '@/hooks/use-auth';
import { useQueryClient } from '@tanstack/react-query';
import { fetchUploadMasterData, uploadMasterDataQueryKey } from '@/lib/upload-master-data';
import { cn } from '@/lib/utils';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';
import { ThemeToggle } from '@/components/theme-toggle';
import { useCommandPalette } from '@/components/layout/command-palette';
import { ChangePasswordModal } from '@/components/dashboard/change-password-modal';

interface NavItem {
  href: Route;
  label: string;
  icon: SikapIconName;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const SIDEBAR_EXPANDED = 256;
const SIDEBAR_COLLAPSED = 72;
const SIDEBAR_INSET = 12;
const SIDEBAR_STORAGE_KEY = 'sikap-sidebar-collapsed';
const SIDEBAR_STORAGE_EVENT = 'sikap:sidebar-collapsed';

function subscribeSidebarCollapsed(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(SIDEBAR_STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(SIDEBAR_STORAGE_EVENT, onChange);
  };
}

function getSidebarCollapsedSnapshot() {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getSidebarCollapsedServerSnapshot() {
  return false;
}

/**
 * Floating Left Sidebar bergaya Tactile Studio (selaras 1:1 Otomasi BRS/Podes/KCDA):
 * - Kartu mengambang sudut 20px di atas kanvas, pil aktif putih terangkat (radius 12px)
 * - Segmen cekung untuk peran dengan dua dashboard (Pimpinan/Ketua Tim)
 * - Ikon SVG solid monokrom kustom, menu terkelompok (<=4 item per grup)
 * - Kaki sidebar ringkas: profil akun, pengalih tema Sistem/Terang/Gelap, sandi, & keluar
 */
export function Sidebar() {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { open: openCommandPalette } = useCommandPalette();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [prefetchedUpload, setPrefetchedUpload] = useState(false);

  const collapsed = React.useSyncExternalStore(
    subscribeSidebarCollapsed,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot
  );

  const setCollapsedPersisted = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      /* abaikan bila storage diblokir */
    }
    window.dispatchEvent(new Event(SIDEBAR_STORAGE_EVENT));
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const prefetchUploadData = useCallback(async () => {
    if (prefetchedUpload) return;
    setPrefetchedUpload(true);
    await queryClient.prefetchQuery({
      queryKey: uploadMasterDataQueryKey,
      queryFn: fetchUploadMasterData,
      staleTime: 1000 * 60 * 5,
    });
  }, [queryClient, prefetchedUpload]);

  useEffect(() => {
    const handler = () => setChangePasswordOpen(true);
    window.addEventListener('sikap:change-password', handler);
    return () => window.removeEventListener('sikap:change-password', handler);
  }, []);

  const isPimpinan = user?.role === 'pimpinan' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';
  const isKetuaTim = user?.role === 'ketua_tim' || isPimpinan;

  // Segmen pengalih dashboard di bawah logo (Pimpinan/Ketua Tim, Ketua Tim/Anggota, atau Anggota)
  const dashboardSwitchers: NavItem[] = isAdmin
    ? []
    : isPimpinan
      ? [
          { href: '/pimpinan', label: 'Pimpinan', icon: 'dashboard' },
          { href: '/ketua_tim', label: 'Ketua Tim', icon: 'users' },
        ]
      : isKetuaTim
        ? [
            { href: '/ketua_tim', label: 'Ketua Tim', icon: 'users' },
            { href: '/pegawai', label: 'Anggota', icon: 'dashboard' },
          ]
        : [
            { href: '/pegawai', label: 'Anggota', icon: 'dashboard' },
          ];

  // Grup navigasi (maksimal 4 item per grup sesuai hukum Cowan)
  const navGroups: NavGroup[] = [];
  if (isAdmin) {
    navGroups.push({
      label: 'Utama',
      items: [
        { href: '/admin', label: 'Monitoring CKP', icon: 'monitoring' },
        { href: '/admin/pegawai', label: 'Kepegawaian', icon: 'users' },
        { href: '/admin/rk', label: 'Rencana Kinerja', icon: 'rk' },
        { href: '/admin/export-penilaian', label: 'Evaluasi Penilaian', icon: 'evaluasi' },
      ],
    });
    navGroups.push({
      label: 'Sistem',
      items: [
        { href: '/admin/periode', label: 'Pengaturan Periode', icon: 'lock' },
        { href: '/admin/logs', label: 'Log Aktivitas', icon: 'zap' },
        { href: '/pegawai/integrasi', label: 'All in CKP App', icon: 'apps' },
      ],
    });
  } else if (isPimpinan) {
    navGroups.push({
      label: 'Pantauan',
      items: [
        { href: '/monitoring', label: 'Monitoring CKP', icon: 'monitoring' },
        { href: '/pimpinan/pegawai', label: 'Data Pegawai', icon: 'users' },
        { href: '/admin/export-penilaian', label: 'Evaluasi Penilaian', icon: 'evaluasi' },
        { href: '/rencana_kinerja', label: 'Rencana Kinerja', icon: 'rk' },
      ],
    });
    navGroups.push({
      label: 'Alat',
      items: [{ href: '/pegawai/integrasi', label: 'All in CKP App', icon: 'apps' }],
    });
  } else if (isKetuaTim) {
    navGroups.push({
      label: 'Kinerja',
      items: [
        { href: '/pegawai/buat-ckp', label: 'Buat CKP', icon: 'buatCkp' },
        { href: '/pegawai/upload', label: 'Upload CKP', icon: 'upload' },
        { href: '/monitoring', label: 'Monitoring CKP', icon: 'monitoring' },
        { href: '/pegawai/evaluasi-penilaian', label: 'Evaluasi Penilaian', icon: 'evaluasi' },
      ],
    });
    navGroups.push({
      label: 'Referensi',
      items: [
        { href: '/rencana_kinerja', label: 'Rencana Kinerja', icon: 'rk' },
        { href: '/pegawai/integrasi', label: 'All in CKP App', icon: 'apps' },
      ],
    });
  } else {
    navGroups.push({
      label: 'Kinerja',
      items: [
        { href: '/pegawai/buat-ckp', label: 'Buat CKP', icon: 'buatCkp' },
        { href: '/pegawai/upload', label: 'Upload CKP', icon: 'upload' },
        { href: '/monitoring', label: 'Monitoring CKP', icon: 'monitoring' },
        { href: '/pegawai/evaluasi-penilaian', label: 'Evaluasi Penilaian', icon: 'evaluasi' },
      ],
    });
    navGroups.push({
      label: 'Referensi',
      items: [
        { href: '/rencana_kinerja', label: 'Rencana Kinerja', icon: 'rk' },
        { href: '/pegawai/integrasi', label: 'All in CKP App', icon: 'apps' },
      ],
    });
  }

  const homeHref: Route = isAdmin
    ? '/admin'
    : isPimpinan
      ? '/pimpinan'
      : isKetuaTim
        ? '/ketua_tim'
        : '/pegawai';

  const allNavItems = [...dashboardSwitchers, ...navGroups.flatMap((g) => g.items)];

  // Prefetch seluruh rute saat main thread idle agar pindah halaman instan
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hrefs = Array.from(new Set(allNavItems.map((i) => i.href))).filter(
      (h) => h && !h.startsWith('#')
    );
    if (hrefs.length === 0) return;

    const warm = () => {
      for (const h of hrefs) {
        try {
          router.prefetch(h);
        } catch {
          /* abaikan */
        }
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') warm();
    };

    let cancelIdle: (() => void) | undefined;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 2000 });
      cancelIdle = () => window.cancelIdleCallback(id);
    } else {
      const id = setTimeout(warm, 1200);
      cancelIdle = () => clearTimeout(id);
    }

    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelIdle?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, user?.role]);

  // Ekspos lebar sidebar efektif (lebar kartu + inset) untuk PageTransition
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty(
      '--sikap-sidebar-w',
      `${(collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED) + SIDEBAR_INSET}px`
    );
  }, [collapsed]);

  const sidebarW = collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED;

  const isActive = (href: string) => {
    if (href.startsWith('#')) return false;
    if (href === '/pegawai' || href === '/pimpinan' || href === '/ketua_tim' || href === '/admin') {
      return pathname === href;
    }
    if (href === '/pimpinan/pegawai') return pathname.startsWith('/pimpinan/pegawai');
    return pathname.startsWith(href);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
  };

  const initials =
    user?.full_name
      ?.split(' ')
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase() || 'U';

  const roleLabel = isAdmin
    ? 'Admin'
    : isPimpinan
      ? 'Pimpinan'
      : user?.role === 'ketua_tim'
        ? 'Ketua Tim'
        : 'Pegawai';

  const renderSidebarBody = (isDrawer: boolean) => {
    const isMini = collapsed && !isDrawer;
    return (
      <div className="flex flex-col h-full w-full min-w-0 select-none">
        {/* ── Kepala Merek + Cari Cepat ── */}
        <div
          className={cn(
            'flex items-center gap-2 px-2 pt-1 pb-3',
            isMini ? 'justify-center pb-2' : 'justify-between border-b'
          )}
          style={!isMini ? { borderColor: 'var(--garis)' } : undefined}
        >
          <Link
            href={homeHref}
            prefetch={true}
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center gap-2.5 px-1 py-1 rounded-[10px] min-w-0 transition-opacity hover:opacity-85"
            title="SIKAP — Beranda"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/sikap-icon.svg"
              alt=""
              className="h-[22px] w-[22px] rounded-[6px] flex-shrink-0 dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/sikap-icon-dark.svg"
              alt=""
              className="hidden h-[22px] w-[22px] rounded-[6px] flex-shrink-0 dark:block"
            />
            {!isMini && (
              <span
                className="text-[15px] font-semibold tracking-[-0.015em] truncate"
                style={{ color: 'var(--tinta)' }}
              >
                SIKAP
              </span>
            )}
          </Link>

          {!isMini && (
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  openCommandPalette();
                }}
                className="tombol-ikon"
                title="Cari cepat (Ctrl+K)"
                aria-label="Buka pencarian cepat (Ctrl+K)"
              >
                <SikapIcon name="search" size={16} />
              </button>
              {isDrawer && (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="tombol-ikon"
                  aria-label="Tutup menu"
                >
                  <SikapIcon name="close" size={16} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── Pengalih Dashboard Segmen Cekung (ala Tessera) ── */}
        {dashboardSwitchers.length > 0 && !isMini && (
          <div className="px-1 mt-2.5" role="navigation" aria-label="Pilih ruang dashboard">
            <div className="sikap-segmen">
              {dashboardSwitchers.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn('sikap-segmen-item', active && 'aktif')}
                  >
                    <SikapIcon name={item.icon} size={15} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Daftar Navigasi Kontekstual ── */}
        <nav
          className={cn(
            'flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-1 py-1 space-y-5',
            dashboardSwitchers.length > 0 ? 'mt-3' : 'mt-4'
          )}
          aria-label="Navigasi utama"
        >
          {/* Mode ciut: tampilkan pintasan dashboard di atas item lain */}
          {isMini && dashboardSwitchers.length > 0 && (
            <div className="space-y-1">
              {dashboardSwitchers.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    title={`Dashboard ${item.label}`}
                    aria-label={`Dashboard ${item.label}`}
                    aria-current={active ? 'page' : undefined}
                    className={cn('sikap-nav-row justify-center px-0', active && 'aktif')}
                  >
                    <SikapIcon name={item.icon} size={17} className="sikap-nav-icon" />
                  </Link>
                );
              })}
            </div>
          )}

          {navGroups.map((group) => (
            <div key={group.label} className="space-y-0.5">
              {!isMini && <p className="sikap-nav-group-label">{group.label}</p>}
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setMobileOpen(false)}
                    title={isMini ? item.label : undefined}
                    aria-label={isMini ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'sikap-nav-row',
                      isMini && 'justify-center px-0',
                      active && 'aktif'
                    )}
                    onMouseEnter={() => {
                      if (item.href === '/pegawai/upload') void prefetchUploadData();
                    }}
                  >
                    <SikapIcon name={item.icon} size={17} className="sikap-nav-icon" />
                    {!isMini && <span className="truncate min-w-0">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* ── Kaki Sidebar: Profil Ringkas + Bilah Utilitas ── */}
        <div
          className="pt-3 px-1 flex flex-col gap-2 flex-shrink-0"
          style={{ borderTop: '1px solid var(--garis)' }}
        >
          {user && (
            <div
              className={cn(
                'flex items-center gap-2.5 px-2 py-1.5 rounded-[12px]',
                isMini && 'justify-center px-0'
              )}
            >
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold flex-shrink-0"
                style={{
                  background: 'var(--aksen-lembut)',
                  color: 'var(--aksen-tinta)',
                }}
                title={`${user.full_name || 'User'} — ${roleLabel}`}
                aria-hidden="true"
              >
                {initials}
              </div>
              {!isMini && (
                <div className="min-w-0 flex-1">
                  <p
                    className="text-[13px] font-medium leading-tight truncate"
                    style={{ color: 'var(--tinta)' }}
                    title={user.full_name || 'User'}
                  >
                    {user.full_name || 'User'}
                  </p>
                  <p
                    className="text-[11.5px] leading-tight truncate mt-0.5"
                    style={{ color: 'var(--redup)' }}
                    title={user.jabatan ? `${user.jabatan} (${roleLabel})` : roleLabel}
                  >
                    {user.jabatan || roleLabel}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Bilah utilitas ringkas */}
          {isMini ? (
            <div className="flex flex-col items-center gap-1">
              <ThemeToggle variant="sidebar" collapsed />
              <button
                type="button"
                onClick={() => setCollapsedPersisted(false)}
                className="tombol-ikon"
                title="Perluas sidebar"
                aria-label="Perluas sidebar"
                aria-expanded={false}
              >
                <SikapIcon name="chevronRight" size={15} />
              </button>
              <button
                type="button"
                onClick={() => setChangePasswordOpen(true)}
                className="tombol-ikon"
                title="Ganti kata sandi"
                aria-label="Ganti kata sandi"
              >
                <SikapIcon name="lock" size={15} />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="tombol-ikon"
                title="Keluar"
                aria-label="Keluar dari aplikasi"
              >
                <SikapIcon name="logout" size={15} />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1 px-0.5">
              <ThemeToggle variant="sidebar" />
              <div className="flex items-center gap-0.5">
                {!isDrawer && (
                  <button
                    type="button"
                    onClick={() => setCollapsedPersisted(true)}
                    className="tombol-ikon"
                    title="Ciutkan sidebar"
                    aria-label="Ciutkan sidebar"
                    aria-expanded={true}
                  >
                    <SikapIcon name="chevronLeft" size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setChangePasswordOpen(true)}
                  className="tombol-ikon"
                  title="Ganti kata sandi"
                  aria-label="Ganti kata sandi"
                >
                  <SikapIcon name="lock" size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="tombol-ikon"
                  title={signingOut ? 'Keluar…' : 'Keluar'}
                  aria-label="Keluar dari aplikasi"
                >
                  <SikapIcon name="logout" size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Tombol menu mobile */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed top-3 left-3 z-[310] lg:hidden w-9 h-9 rounded-[10px] flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-95"
        style={{
          background: 'var(--permukaan)',
          color: 'var(--tinta)',
          border: '1px solid var(--garis-kuat)',
          boxShadow: 'var(--bayang-pil)',
        }}
        aria-label="Buka menu navigasi"
        aria-expanded={mobileOpen}
        aria-controls="sikap-mobile-sidebar"
      >
        <SikapIcon name="menu" size={17} />
      </button>

      {/* Scrim mobile */}
      <div
        className={cn(
          'fixed inset-0 z-[340] lg:hidden transition-opacity duration-200',
          mobileOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        style={{ background: 'var(--scrim)' }}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* Drawer mobile */}
      <aside
        id="sikap-mobile-sidebar"
        aria-label="Menu navigasi"
        inert={!mobileOpen}
        className={cn(
          'sikap-sidebar-drawer fixed inset-y-0 left-0 z-[350] lg:hidden transition-transform duration-200',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        style={{
          width: SIDEBAR_EXPANDED,
          transitionTimingFunction: 'var(--ease-drawer)',
        }}
      >
        {renderSidebarBody(true)}
      </aside>

      {/* Desktop Floating Sidebar (inset 12px dari tepi viewport) */}
      <aside
        className="sikap-sidebar hidden lg:flex lg:fixed z-[300]"
        style={{
          top: SIDEBAR_INSET,
          left: SIDEBAR_INSET,
          height: `calc(100vh - ${SIDEBAR_INSET * 2}px)`,
          width: sidebarW,
          transition: 'width 200ms var(--ease-out)',
        }}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Spacer desktop mengikuti lebar kartu + inset */}
      <div
        className="hidden lg:block lg:flex-shrink-0"
        style={{
          width: sidebarW + SIDEBAR_INSET,
          transition: 'width 200ms var(--ease-out)',
        }}
        aria-hidden="true"
      />

      <ChangePasswordModal
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </>
  );
}
