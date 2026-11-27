"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { runSafeRead } from '@/lib/supabase/read';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { Header } from '@/components/layout/header';
import { PeriodFilter } from '@/components/dashboard/period-filter';
import { Skeleton } from '@/components/ui/skeleton';
import { getBulanName, getDefaultPeriod } from '@/lib/utils';
import { exportRekapToExcel } from '@/lib/excel/exporter';
import type { CKPUpload, UploadStatus, User } from '@/types/database';
import { toast } from 'sonner';
import {
  Users, Clock, CheckCircle2, Search,
  RefreshCw, Download, WifiOff, ArrowRight, TrendingUp,
} from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';

import { KPICard } from '@/components/dashboard/kpi-card';
import { StatusLabel } from '@/components/dashboard/status-badge';
import { PegawaiCard, PegawaiCardSkeleton, type PegawaiRow } from '@/components/dashboard/pegawai-card';
import { FetchingBar, FetchingOverlay } from '@/components/dashboard/filter-loading';
import { usePeriodParams } from '@/hooks/use-period-params';
import { getAllDinilaiPimpinanUserIds } from '@/lib/penilai';
// ─── Completion Rate Widget ────────────────────────────────
function CompletionWidget({ uploaded, total, loading }: { uploaded: number; total: number; loading: boolean }) {
  return (
    <KPICard
      icon={<Users size={18} />}
      value={
        <div className="flex items-baseline gap-1">
          <span>{uploaded}</span>
          <span className="text-base font-normal" style={{ color: 'var(--text-tertiary)' }}>/{total}</span>
        </div>
      }
      label="Tingkat Pelaporan"
      sub="pegawai melapor"
      loading={loading}
    />
  );
}

// ─── Main page ─────────────────────────────────────────────
export default function PimpinanKetuaTimDashboardClient() {
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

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
    queryKey: ['pimpinan-ketua-tim-uploads', bulan, tahun],
    queryFn: () =>
      runSafeRead(async (supabase, signal) => {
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

        // Roster penilaian pimpinan: semua ketua tim + pegawai Statistisi Ahli Madya
        // (seluruh RK-nya dinilai pimpinan, baik tim sendiri maupun tim lain).
        const pimpinanOnlyIds = await getAllDinilaiPimpinanUserIds(supabase, signal);
        const rosterFilter = pimpinanOnlyIds.length > 0
          ? `role.eq.ketua_tim,id.in.(${pimpinanOnlyIds.join(',')})`
          : 'role.eq.ketua_tim';
        const [uploadsRes, usersRes] = await Promise.all([
          uploadsQuery.abortSignal(signal),
          supabase
            .from('users')
            .select('*, rk_ketua_tim_mapping!rk_ketua_tim_mapping_ketua_tim_id_fkey(tim_kerja)')
            .or(rosterFilter)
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

        const newUsers = (usersRes.data as any[] || []).map((u) => {
          let timKerja = null;
          if (u.rk_ketua_tim_mapping && u.rk_ketua_tim_mapping.length > 0) {
            timKerja = u.rk_ketua_tim_mapping.find((m: any) => m.tim_kerja)?.tim_kerja || u.rk_ketua_tim_mapping[0].tim_kerja;
          }
          return {
            ...u,
            unit_kerja: u.unit_kerja || timKerja || null,
          };
        }) as User[];

        return { uploads: newUploads, users: newUsers };
      }),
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
        if (statusFilter === 'submitted') {
            return r.upload?.status === 'submitted' || r.upload?.status === 'scored';
        }
        return r.upload?.status === statusFilter;
      });
    }

    // 3. Sorting (Default: Menunggu Review -> Disetujui -> Belum Lapor)
    return result.sort((a, b) => {
      const getStatusScore = (upload: CKPUpload | null) => {
        if (!upload || !upload.status) return 4; // Belum Lapor
        if (upload.status === 'approved') return 3; // Disetujui
        if (upload.status === 'scored') return 1; // Sudah Dinilai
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

  const handleExportRekap = async () => {
    await exportRekapToExcel(uploads, bulan, tahun);
    toast.success('Rekap Excel berhasil diunduh');
  };

  // ── Error state ─────────────────────────────────────────
  if (error && !loading && uploads.length === 0 && allUsers.length === 0) {
    return (
      <>
        <Header />
        <div className="p-8 max-w-md mx-auto text-center py-24">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl flex items-center justify-center"
               style={{ background: 'var(--sand-subtle)' }}>
            <WifiOff className="h-7 w-7" style={{ color: 'var(--text-tertiary)' }} />
          </div>
          <h3 className="text-[17px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Gagal Memuat Data</h3>
          <p className="text-[14px] mb-6" style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button onClick={() => refetch()} className="btn-primary">
            <RefreshCw className="h-4 w-4" /> Coba Lagi
          </button>
        </div>
      </>
    );
  }

  // ── Main render ─────────────────────────────────────────
  return (
    <>
      <Header pendingCount={pendingCount} showExport onExport={handleExportRekap} />
      <div className="relative p-4 lg:p-8 space-y-6 page-enter">

        <FetchingBar show={isFiltering} />

        {/* ── Konteks halaman ───────────────────────────
            Judul sudah ada di header (sticky). */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[13px] font-semibold"
                  style={{ color: 'var(--text-tertiary)' }}>
              Periode
            </span>
            <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {getPeriodName(bulan)} {tahun}
            </span>
            {!isCurrentPeriod && (
              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-medium"
                    style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                Filter aktif
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <PeriodFilter
              bulan={bulan} tahun={tahun}
              onBulanChange={setBulan} onTahunChange={setTahun}
            />
            <button
              onClick={() => refetch()}
              className="filter-btn"
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleExportRekap}
              className="filter-btn"
              title="Export rekap ke Excel"
              aria-label="Export rekap ke Excel"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ── KPI Cards ─────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <CompletionWidget uploaded={uploadedCount} total={totalPegawai} loading={loading} />
          <KPICard icon={<Clock size={18} style={{ color: 'var(--warning)' }} />} value={pendingCount} label="Menunggu Review" sub="Perlu diproses" iconBg="var(--warning-soft)" loading={loading} />
          <KPICard icon={<CheckCircle2 size={18} style={{ color: 'var(--success)' }} />} value={approvedCount} label="Disetujui" sub="Bulan ini" iconBg="var(--success-soft)" loading={loading} />
          <KPICard icon={<TrendingUp size={18} style={{ color: 'var(--primary)' }} />} value={`${avgCapaian}%`} label="Rata-rata Capaian" sub="Tim bulan ini" iconBg="var(--primary-soft)" loading={loading} />
        </div>

        {/* ── Rekap per Pegawai section ─────────────── */}
        <div className="relative">
          <FetchingOverlay show={isFiltering} label={`Memuat ${getPeriodName(bulan)} ${tahun}…`} />
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-[17px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>Rekap per Pegawai</h3>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>{filteredRows.length} pegawai ditampilkan</p>
            </div>
            <Link
              href="/pimpinan/pegawai"
              prefetch={true}
              className="text-[13px] font-medium flex items-center gap-1 transition-colors"
              style={{ color: 'var(--primary)' }}
            >
              Lihat tabel lengkap <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {/* Controls: Search and Filter */}
          <div className="flex flex-col md:flex-row gap-3 mb-5">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: 'var(--text-tertiary)' }} />
              <input
                type="search"
                placeholder="Cari pegawai..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Cari pegawai"
                className="w-full pl-9 h-10 text-[13px] rounded-xl transition-all duration-200"
                style={{
                  background: 'var(--sand-subtle)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'submitted', label: 'Menunggu Review' },
                { id: 'scored', label: 'Sudah Dinilai' },
                { id: 'approved', label: 'Disetujui' },
                { id: 'belum_lapor', label: 'Belum Lapor' }
              ].map(st => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={`px-3.5 py-2 rounded-xl text-[12px] font-medium transition-all duration-200 ${statusFilter === st.id ? 'shadow-sm' : 'hover:bg-[var(--sand-subtle)]'}`}
                  style={statusFilter === st.id 
                    ? { background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid var(--primary-ring)' } 
                    : { background: 'var(--card-bg)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid kartu pegawai */}
          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
              {[...Array(6)].map((_, i) => <PegawaiCardSkeleton key={i} />)}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="text-center py-12">
              <EmptyState className="py-0" illustration="search" title="Tidak ada pegawai ditemukan" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-[13px] font-medium transition-colors"
                  style={{ color: 'var(--primary)' }}
                >
                  Hapus pencarian
                </button>
              )}
            </div>
          ) : (
            <div key={`${bulan}-${tahun}`} className="card-list grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-4">
              {filteredRows.map(row => <PegawaiCard key={row.user.id} row={row} source="ketua_tim" bulan={bulan} tahun={tahun} />)}
            </div>
          )}
        </div>

      </div>
    </>
  );
}