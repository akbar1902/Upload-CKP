"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { runSafeRead, withTimeoutRetry } from '@/lib/supabase/read';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { Header } from '@/components/layout/header';
import { PeriodFilter } from '@/components/dashboard/period-filter';
import { Skeleton } from '@/components/ui/skeleton';
import { getDefaultPeriod, getBulanName } from '@/lib/utils';
import { exportRekapToExcel } from '@/lib/excel/exporter';
import { downloadAllCkpZip } from '@/lib/zip/exporter';
import type { CKPUpload, UploadStatus, User } from '@/types/database';
import { toast } from 'sonner';
import { SikapIcon } from '@/components/ui/sikap-icon';

import { KPICard } from '@/components/dashboard/kpi-card';
import { StatusLabel } from '@/components/dashboard/status-badge';
import { PegawaiCard, PegawaiCardSkeleton, type PegawaiRow } from '@/components/dashboard/pegawai-card';
import { ScreenshotButton } from '@/components/ui/screenshot-button';
import { FetchingBar, FetchingOverlay } from '@/components/dashboard/filter-loading';
import { usePeriodParams } from '@/hooks/use-period-params';
import { getMonitoringRekap } from '@/app/actions/monitoring';

// ─── Completion Rate Widget ────────────────────────────────
function CompletionWidget({ uploaded, total, loading }: { uploaded: number; total: number; loading: boolean }) {
  return (
    <KPICard
      icon={<SikapIcon name="users" size={17} />}
      value={
        <div className="flex items-baseline gap-1">
          <span>{uploaded}</span>
          <span className="text-[15px] font-normal" style={{ color: 'var(--redup)' }}>/{total}</span>
        </div>
      }
      label="Tingkat pelaporan"
      loading={loading}
    />
  );
}

// ─── Main page ─────────────────────────────────────────────
export default function PimpinanDashboard({
  readOnly = false,
  viewerRole,
  serverData = false,
}: {
  /** Paksa mode lihat-saja (dipakai halaman /monitoring untuk non-pimpinan). */
  readOnly?: boolean;
  /** Peran efektif dari server; fallback ke sesi di client. */
  viewerRole?: string;
  /**
   * Ambil data lewat server action (service-role) alih-alih query browser.
   * Dipakai /monitoring agar semua peran melihat rekap seluruh pegawai,
   * bukan hanya baris yang lolos RLS miliknya sendiri.
   */
  serverData?: boolean;
} = {}) {
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  // Hanya pimpinan yang boleh menilai & menyetujui. Admin dan peran lain
  // (ketua_tim, anggota) melihat dashboard ini sebagai view-only.
  const role = viewerRole ?? user?.role ?? 'anggota';
  const canManage = !readOnly && role === 'pimpinan';
  // Nilai (skor SKP) hanya boleh dilihat admin & pimpinan.
  const canViewScores = role === 'pimpinan' || role === 'admin';
  // Halaman pengelolaan (Data Pegawai / Monitoring Penilaian) hanya untuk
  // pimpinan & admin — middleware menolak peran lain.
  const canOpenManagementPages = role === 'pimpinan' || role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isZipping, setIsZipping] = useState(false);

  const searchParams = useSearchParams();

  const defaultPeriod = getDefaultPeriod(10);
  const currentMonth = defaultPeriod.bulan;
  const currentYear = defaultPeriod.tahun;

  const paramBulan = searchParams.get('bulan');
  const paramTahun = searchParams.get('tahun');
  const bulan: string | number = paramBulan && paramBulan.startsWith('T') ? paramBulan : (paramBulan ? parseInt(paramBulan) : currentMonth);
  const tahun = paramTahun ? parseInt(paramTahun) : currentYear;

  const isCurrentPeriod = bulan === currentMonth && tahun === currentYear;

  const setPeriod = usePeriodParams();

  // Ganti periode via native History API → tanpa round-trip RSC ke server.
  const setBulan = (b: string | number) => {
    setPeriod({ bulan: b, tahun });
  };

  const setTahun = (t: number) => {
    setPeriod({ bulan, tahun: t });
  };

  const { data, isPending: queryPending, isFetching: queryFetching, error: queryError, refetch } = useQuery({
    queryKey: ['pimpinan-uploads', bulan, tahun],
    queryFn: () => {
      // /monitoring: data diambil lewat server action (service-role) agar
      // semua peran melihat rekap seluruh pegawai.
      if (serverData) {
        return withTimeoutRetry(() => getMonitoringRekap(bulan, tahun), {
          attempts: 2,
          timeoutMs: 15000,
        }).then((res) => {
          if (res.error || !res.data) {
            throw new Error(res.error || 'Gagal memuat data monitoring');
          }
          return {
            uploads: res.data.uploads as unknown as (CKPUpload & { user?: User })[],
            users: res.data.users as unknown as User[],
          };
        });
      }

      return runSafeRead(async (supabase, signal) => {
        let uploadsQuery = supabase
          .from('ckp_uploads')
          .select('*, user:user_id(id, email, full_name, nip, role, unit_kerja, is_active)')
          .eq('tahun', tahun)
          .order('uploaded_at', { ascending: false });

        if (typeof bulan === 'string' && bulan.startsWith('T')) {
          const triwulanMap: Record<string, number[]> = {
            'T1': [1, 2, 3],
            'T2': [4, 5, 6],
            'T3': [7, 8, 9],
            'T4': [10, 11, 12]
          };
          uploadsQuery = uploadsQuery.in('bulan', triwulanMap[bulan] || []);
        } else {
          uploadsQuery = uploadsQuery.eq('bulan', bulan);
        }

        const [uploadsRes, usersRes] = await Promise.all([
          uploadsQuery.abortSignal(signal),
          supabase
            .from('users')
            .select('id, email, full_name, nip, role, unit_kerja, is_active, rk_ketua_tim_mapping!rk_ketua_tim_mapping_ketua_tim_id_fkey(tim_kerja)')
            .in('role', ['anggota', 'ketua_tim'])
            .eq('is_active', true)
            .order('full_name')
            .abortSignal(signal),
        ]);

        if (uploadsRes.error) throw new Error(`Gagal memuat data upload: ${uploadsRes.error.message}`);
        if (usersRes.error) throw new Error(`Gagal memuat data pegawai: ${usersRes.error.message}`);

        const newUploads = (uploadsRes.data || []).map((u: Record<string, unknown>) => ({
          ...u,
          user: u.user as User | undefined,
        })) as (CKPUpload & { user?: User })[];

        type UserWithMapping = User & {
          rk_ketua_tim_mapping?: { tim_kerja: string | null }[] | null;
        };
        const newUsers = ((usersRes.data as UserWithMapping[] | null) || []).map((u) => {
          const mappings = u.rk_ketua_tim_mapping ?? [];
          const timKerja = mappings.find((m) => m.tim_kerja)?.tim_kerja ?? null;
          return { ...u, unit_kerja: timKerja || u.unit_kerja || null } as User;
        });

        return { uploads: newUploads, users: newUsers };
      });
    },
    enabled: !!user && !authLoading,
    networkMode: 'always',
    staleTime: 1000 * 60 * 5, // 5 minutes
    placeholderData: keepPreviousData,
    retry: false,
  });

  const loading = authLoading || queryPending;
  // Refetch di background (ganti periode / refresh) sementara data lama tetap tampil.
  const isFiltering = !loading && queryFetching;

  // Beri tahu pengguna bila pemuatan periode gagal (data lama tetap tampil).
  useEffect(() => {
    if (queryError) {
      toast.error('Gagal memuat data periode ini. Silakan coba lagi.', { id: 'period-fetch-error' });
    }
  }, [queryError]);

  const uploads = data?.uploads || [];
  const allUsers = data?.users || [];
  const error = queryError ? queryError.message : null;

  // Realtime
  // Catatan filter: postgres_changes hanya mengevaluasi SATU ekspresi filter;
  // beberapa kondisi AND dipisah koma (bukan '&'). Saat triwulan, kolom `bulan`
  // berisi 'T1'..'T4' sehingga filter `bulan=eq.` tidak pernah cocok — cukup
  // filter `tahun` (bulan sudah dicakup oleh query periode di atasnya).
  useEffect(() => {
    const channelName = `pimpinan-${bulan}-${tahun}`;
    const realtimeFilter = typeof bulan === 'string' && bulan.startsWith('T')
      ? `tahun=eq.${tahun}`
      : `bulan=eq.${bulan},tahun=eq.${tahun}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'ckp_uploads',
        filter: realtimeFilter,
      }, () => refetch())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, bulan, tahun, refetch]);

  const isTriwulan = typeof bulan === 'string' && bulan.startsWith('T');

  // Build rows
  const pegawaiRows = useMemo((): PegawaiRow[] => {
    return allUsers.map(user => {
      const userUploads = uploads.filter(u => u.user_id === user.id);
      if (userUploads.length === 0) {
        return { user, upload: null };
      }

      if (!isTriwulan) {
        return {
          user,
          upload: userUploads[0] ?? null,
        };
      }

      // Triwulan aggregation
      const totalEntries = userUploads.reduce((sum, u) => sum + (u.total_entries || 0), 0);
      const avgProgres = userUploads.length > 0
        ? userUploads.reduce((sum, u) => sum + (u.avg_progres || 0), 0) / userUploads.length
        : 0;

      const scoredUploads = userUploads.filter(u => u.rata_rata_nilai !== null && u.rata_rata_nilai !== undefined);
      const avgScore = scoredUploads.length > 0
        ? scoredUploads.reduce((sum, u) => sum + (u.rata_rata_nilai || 0), 0) / scoredUploads.length
        : null;

      let aggregatedStatus = userUploads[0].status;
      if (userUploads.some(u => u.status === 'revision_required')) {
        aggregatedStatus = 'revision_required';
      } else if (userUploads.some(u => u.status === 'submitted')) {
        aggregatedStatus = 'submitted';
      } else if (userUploads.some(u => u.status === 'scored')) {
        aggregatedStatus = 'scored';
      } else if (userUploads.every(u => u.status === 'approved')) {
        aggregatedStatus = 'approved';
      }

      const aggregatedUpload: CKPUpload & { user?: User } = {
        ...userUploads[0],
        total_entries: totalEntries,
        avg_progres: avgProgres,
        rata_rata_nilai: avgScore,
        status: aggregatedStatus,
      };

      return {
        user,
        upload: aggregatedUpload,
      };
    });
  }, [allUsers, uploads, isTriwulan]);

  // Filter and sort by search and status
  const filteredRows = useMemo(() => {
    let result = pegawaiRows;

    // 1. Search Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(r =>
        r.user.full_name.toLowerCase().includes(q) ||
        r.user.nip?.toLowerCase().includes(q) ||
        r.user.unit_kerja?.toLowerCase().includes(q)
      );
    }

    // 2. Status Filter
    if (statusFilter !== 'all') {
      result = result.filter(r => {
        if (statusFilter === 'belum_lapor') {
          return !r.upload || !r.upload.status;
        }
        return r.upload?.status === statusFilter;
      });
    }

    // 3. Sorting (Default: Menunggu Review -> Disetujui -> Belum Lapor)
    return result.sort((a, b) => {
      const getStatusScore = (upload: CKPUpload | null) => {
        if (!upload || !upload.status) return 4; // Belum Lapor
        if (upload.status === 'approved') return 3; // Disetujui
        if (upload.status === 'scored') return 1; // Sudah Dinilai (highest priority for approval)
        if (upload.status === 'submitted') return 2; // Menunggu Review
        return 5; // Lainnya
      };

      const scoreA = getStatusScore(a.upload as CKPUpload | null);
      const scoreB = getStatusScore(b.upload as CKPUpload | null);

      if (scoreA !== scoreB) {
        return scoreA - scoreB;
      }
      
      // If same status, sort alphabetically by name
      return a.user.full_name.localeCompare(b.user.full_name);
    });
  }, [pegawaiRows, searchQuery, statusFilter]);

  // Stats
  const totalPegawai = allUsers.length;

  const uniqueUploads = useMemo(() => {
    return pegawaiRows.map(r => r.upload).filter((u): u is CKPUpload & { user?: User } => u !== null);
  }, [pegawaiRows]);

  const uploadedCount = uniqueUploads.length;
  const pendingCount = uniqueUploads.filter(u => u.status === 'submitted' || u.status === 'scored').length;
  const approvedCount = uniqueUploads.filter(u => u.status === 'approved').length;
  const avgCapaian = uniqueUploads.length > 0
    ? Math.round(uniqueUploads.reduce((s, u) => s + (u.avg_progres || 0), 0) / uniqueUploads.length)
    : 0;

  const getPeriodName = (p: string | number) => {
    if (typeof p === 'string' && p.startsWith('T')) {
      const tMap: Record<string, string> = {
        'T1': 'Triwulan I (Jan-Mar)',
        'T2': 'Triwulan II (Apr-Jun)',
        'T3': 'Triwulan III (Jul-Sep)',
        'T4': 'Triwulan IV (Okt-Des)',
      };
      return tMap[p] || p;
    }
    return getBulanName(p as number);
  };

  const handleDownloadZip = async () => {
    try {
      setIsZipping(true);
      toast.loading('Sedang menyiapkan file ZIP...', { id: 'zip-download' });
      await downloadAllCkpZip(uploads, bulan, tahun);
      toast.success('File ZIP berhasil diunduh', { id: 'zip-download' });
    } catch (err: any) {
      toast.error(err.message || 'Gagal mendownload ZIP', { id: 'zip-download' });
    } finally {
      setIsZipping(false);
    }
  };

  const handleExportRekap = async () => {
    await exportRekapToExcel(isTriwulan ? uniqueUploads : uploads, bulan, tahun);
    toast.success('Rekap Excel berhasil diunduh');
  };

  // ── Error state ─────────────────────────────────────────
  if (error && !loading && uploads.length === 0 && allUsers.length === 0) {
    return (
      <>
        <Header />
        <div className="p-8 max-w-md mx-auto text-center py-20">
          <div className="w-11 h-11 mx-auto mb-4 rounded-[12px] flex items-center justify-center"
               style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}>
            <SikapIcon name="wifiOff" size={20} />
          </div>
          <h3 className="text-[16px] font-semibold mb-1.5" style={{ color: 'var(--tinta)' }}>Gagal memuat data</h3>
          <p className="text-[13.5px] mb-5" style={{ color: 'var(--sekunder)' }}>{error}</p>
          <button type="button" onClick={() => refetch()} className="btn-primary">
            <SikapIcon name="refresh" size={15} />
            <span>Coba lagi</span>
          </button>
        </div>
      </>
    );
  }

  // ── Main render ─────────────────────────────────────────
  return (
    <>
      <Header pendingCount={pendingCount} showExport={canViewScores} onExport={handleExportRekap} />
      <div className="relative px-5 sm:px-6 lg:px-8 py-5 space-y-5 page-enter">

        <FetchingBar show={isFiltering} />

        {/* ── Konteks periode + aksi ── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-medium" style={{ color: 'var(--redup)' }}>
              Periode
            </span>
            <span className="text-[13.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
              {getPeriodName(bulan)} {tahun}
            </span>
            {!isCurrentPeriod && (
              <span
                className="inline-flex items-center gap-1 text-[11.5px] px-2 py-0.5 rounded-full font-medium"
                style={{ background: 'var(--peringatan-lembut)', color: 'var(--peringatan-tinta)' }}
              >
                Filter aktif
              </span>
            )}
            {!canManage && (
              <span
                className="inline-flex items-center gap-1 text-[11.5px] px-2 py-0.5 rounded-full font-medium"
                style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
              >
                <SikapIcon name="lock" size={11} />
                <span>Lihat saja</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {canManage && pendingCount > 0 && (
              <Link
                href={`/pimpinan/approval?bulan=${bulan}&tahun=${tahun}`}
                className="btn-primary hidden sm:inline-flex"
              >
                <SikapIcon name="zap" size={14} />
                <span>Persetujuan cepat</span>
                <span
                  className="angka-tabular px-1.5 py-0.5 rounded-[6px] text-[11px] leading-none"
                  style={{ background: 'rgba(255,255,255,0.18)' }}
                >
                  {pendingCount}
                </span>
              </Link>
            )}
            {canOpenManagementPages && (
              <Link
                href={role === 'admin' ? `/admin/monitoring-penilaian?bulan=${bulan}&tahun=${tahun}` : `/pimpinan/monitoring-penilaian?bulan=${bulan}&tahun=${tahun}`}
                className="btn-secondary hidden sm:inline-flex"
              >
                <SikapIcon name="users" size={14} />
                <span>Monitoring penilaian</span>
              </Link>
            )}
            <PeriodFilter
              bulan={bulan} tahun={tahun}
              onBulanChange={setBulan} onTahunChange={setTahun}
            />
            <button
              type="button"
              onClick={() => refetch()}
              className="filter-btn !px-2.5"
              title="Muat ulang data"
              aria-label="Muat ulang data"
            >
              <SikapIcon name="refresh" size={15} className={queryFetching ? 'animate-spin' : ''} />
            </button>
            {canViewScores && (
              <>
                <button
                  type="button"
                  onClick={handleExportRekap}
                  className="filter-btn !px-2.5"
                  title="Export rekap ke Excel"
                  aria-label="Export rekap ke Excel"
                >
                  <SikapIcon name="download" size={15} />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isZipping || uploads.length === 0}
                  className="filter-btn !px-2.5"
                  title="Unduh semua berkas asli (ZIP)"
                  aria-label="Unduh semua berkas asli (ZIP)"
                >
                  <SikapIcon name="archive" size={15} className={isZipping ? 'opacity-50' : ''} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── KPI Cards ─────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <CompletionWidget uploaded={uploadedCount} total={totalPegawai} loading={loading} />
          <KPICard icon={<SikapIcon name="clock" size={17} />} value={pendingCount} label="Menunggu review" loading={loading} tone={pendingCount > 0 ? 'attention' : 'default'} />
          <KPICard icon={<SikapIcon name="check" size={17} />} value={approvedCount} label="Disetujui" loading={loading} />
          <KPICard icon={<SikapIcon name="trend" size={17} />} value={`${avgCapaian}%`} label="Rata-rata capaian" loading={loading} />
        </div>

        {/* ── Rekap per Pegawai section ── */}
        <div id="export-pegawai-section" className="relative space-y-4">
          <FetchingOverlay show={isFiltering} label={`Memuat ${getPeriodName(bulan)} ${tahun}…`} />
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[16.5px] font-semibold tracking-[-0.015em]" style={{ color: 'var(--tinta)' }}>
                Rekap per pegawai
              </h3>
              {(searchQuery || statusFilter !== 'all') && (
                <p className="angka-tabular text-[12.5px] mt-0.5" style={{ color: 'var(--redup)' }}>
                  {filteredRows.length} hasil ditemukan
                </p>
              )}
            </div>
            {canOpenManagementPages && (
              <Link
                href="/pimpinan/pegawai"
                prefetch={true}
                className="lihat-tabel-link text-[13px] font-medium inline-flex items-center gap-1"
              >
                <span>Lihat tabel lengkap</span>
                <SikapIcon name="arrowRight" size={13} />
              </Link>
            )}
          </div>

          {/* Controls: Search and Filter */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="search-input w-full md:w-64">
              <SikapIcon name="search" size={14} style={{ color: 'var(--redup)' }} />
              <input
                type="search"
                placeholder="Cari pegawai…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari pegawai"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'submitted', label: 'Menunggu review' },
                { id: 'scored', label: 'Sudah dinilai' },
                { id: 'revision_required', label: 'Perlu revisi' },
                { id: 'approved', label: 'Disetujui' },
                { id: 'belum_lapor', label: 'Belum lapor' },
              ].map((st) => {
                const active = statusFilter === st.id;
                const attention = st.id === 'submitted' || st.id === 'revision_required';
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    aria-pressed={active}
                    className={`filter-btn !h-9 !px-3 !text-[12.5px] ${active ? (attention ? 'active attention' : 'active') : ''}`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 md:ml-auto">
              <ScreenshotButton
                targetId="export-pegawai-section"
                filename={`Dashboard_Pegawai_${getPeriodName(bulan)}_${tahun}`}
                size="icon"
              />
            </div>
          </div>

          {/* Grid kartu pegawai */}
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...Array(6)].map((_, i) => <PegawaiCardSkeleton key={i} />)}
            </div>
          ) : filteredRows.length === 0 ? (
            <div
              className="text-center py-14 rounded-[16px]"
              style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
            >
              <SikapIcon name="search" size={22} className="mx-auto mb-2.5 opacity-45" style={{ color: 'var(--redup)' }} />
              <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>Tidak ada pegawai ditemukan</p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-[13px] font-medium cursor-pointer"
                  style={{ color: 'var(--aksen-tinta)' }}
                >
                  Hapus pencarian
                </button>
              )}
            </div>
          ) : (
            <div key={`${bulan}-${tahun}`} className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredRows.map((row) => (
                <PegawaiCard
                  key={row.user.id}
                  row={row}
                  bulan={bulan}
                  tahun={tahun}
                  readOnly={!canManage}
                  hideScore={!canViewScores}
                />
              ))}
            </div>
          )}
        </div>

      </div>
    </>
  );
}