"use client";

import React, { useMemo, useCallback, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { runSafeRead } from '@/lib/supabase/read';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Header } from '@/components/layout/header';
import { DataDukungLink } from '@/components/ckp/data-dukung-link';
import { ApprovalHistory } from '@/components/ckp/approval-history';
import { CalendarPreview } from '@/components/ckp/calendar-preview';
import { StatusBadge as SharedStatusBadge } from '@/components/dashboard/status-badge';
import { KPICard } from '@/components/dashboard/kpi-card';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { getBulanName, formatDateTime, formatDate, formatTime } from '@/lib/utils';
import { exportToExcel } from '@/lib/excel/exporter';
import type { CKPUpload, CKPEntry, Approval, User } from '@/types/database';
import { toast } from 'sonner';
import {
  ArrowLeft, Download, FileText, TrendingUp, CheckCircle2, Folder, Clock, Users, MessageSquare,
  RefreshCw, Search, SlidersHorizontal, ChevronDown, ChevronUp, WifiOff, Trash2, AlertTriangle,
  LayoutList, CalendarDays,
} from 'lucide-react';
import Link from 'next/link';
import { deleteCkpUploadAction } from '@/app/actions/ckp';
import { useQueryClient } from '@tanstack/react-query';

// ── Helpers ────────────────────────────────────────────────
const MONTH_ABBR = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const ACTIVITY_COLORS = [
  { bg: 'var(--primary-soft)', icon: 'var(--primary)' },
  { bg: '#EFE7DD', icon: '#6B5A44' },
  { bg: 'var(--accent-soft)', icon: 'var(--accent-strong)' },
  { bg: 'var(--success-soft)', icon: 'var(--success-text)' },
  { bg: 'var(--danger-soft)', icon: 'var(--danger-text)' },
  { bg: 'var(--success-soft)', icon: 'var(--success-text)' },
  { bg: 'var(--warning-soft)', icon: 'var(--warning-text)' },
  { bg: 'var(--primary-soft)', icon: 'var(--primary)' },
];
function getActivityColor(idx: number) {
  return ACTIVITY_COLORS[idx % ACTIVITY_COLORS.length];
}

function getProgressClass(pct: number): string {
  // Always use the primary theme color for consistency as requested
  return 'progress-blue'; // progress-blue maps to var(--primary) in globals.css
}

// ── Upload status badge ────────────────────────────────────
function UploadBadge({ status }: { status: string }) {
  return <SharedStatusBadge status={status} />;
}

// Entry-level status badge
function EntryStatusBadge({ progres }: { progres: number }) {
  if (progres >= 100) return (
    <span className="badge-pill badge-approved" role="status">● Selesai</span>
  );
  if (progres > 0) return (
    <span className="badge-pill" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }} role="status">● Berjalan</span>
  );
  return (
    <span className="badge-pill badge-draft" role="status">● Belum mulai</span>
  );
}

// ── Entry Activity Card ────────────────────────────────────
// Ringkas di awal (Rencana Kinerja, Kegiatan, Progres, Nilai SKP, Bukti Dukung);
// Capaian & metadata waktu/baris ditampilkan saat rincian dibuka agar tetap tenang.
function EntryCard({ entry }: { entry: CKPEntry; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const rkLabel = (entry.rencana_kinerja ?? '').trim() || 'Lainnya / Tidak Ditentukan';

  const dt = entry.tanggal_mulai ? new Date(entry.tanggal_mulai) : null;
  const day = dt ? dt.getDate() : '—';
  const monthAbbr = entry.tanggal_mulai
    ? MONTH_ABBR[new Date(entry.tanggal_mulai).getMonth() + 1] ?? '—'
    : '—';
  const weekday = dt ? WEEKDAYS[dt.getDay()] : '';

  const pct = Math.min(entry.progres || 0, 100);
  const progressClass = getProgressClass(pct);

  return (
    <div
      className="activity-card"
      style={entry.catatan_koreksi ? { borderColor: 'var(--peringatan)' } : undefined}
      aria-expanded={expanded}
    >
      {/* ── Main row (klik baris untuk buka/tutup Capaian & rincian) ── */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded(e => !e)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded(prev => !prev);
          }
        }}
        className="flex items-start gap-3.5 sm:gap-4 p-4 sm:px-5 sm:py-4 cursor-pointer text-left"
      >

        {/* Date block (Desktop / tablet only) */}
        <div className="date-block hidden sm:flex">
          <span className="day">{day}</span>
          <span className="month">{monthAbbr}</span>
          {weekday && <span className="weekday">{weekday}</span>}
        </div>

        {/* ─── Mobile Compact Layout (< md screen) ─── */}
        <div className="flex flex-col flex-1 min-w-0 md:hidden space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-medium" style={{ color: 'var(--redup)' }}>Rencana Kinerja</p>
              <h4 className="text-[14.5px] font-bold leading-snug mt-0.5" style={{ color: 'var(--tinta)' }} title={rkLabel}>
                {rkLabel}
              </h4>
            </div>
            <span className="angka-tabular text-[11.5px] flex-shrink-0" style={{ color: 'var(--redup)' }}>
              {formatDate(entry.tanggal_mulai)}
            </span>
          </div>

          <div>
            <p className="text-[11.5px] font-medium" style={{ color: 'var(--redup)' }}>Kegiatan</p>
            <p className="text-[13.5px] font-normal leading-relaxed mt-0.5" style={{ color: 'var(--sekunder)' }}>
              {entry.kegiatan || '—'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t text-[12.5px]" style={{ borderColor: 'var(--garis)' }}>
            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              {entry.data_dukung ? (
                <DataDukungLink value={entry.data_dukung} />
              ) : (
                <span style={{ color: 'var(--redup)' }}>Tanpa bukti</span>
              )}
            </div>

            <div className="flex items-center gap-3 angka-tabular">
              <span className="font-medium" style={{ color: 'var(--sekunder)' }}>
                Nilai{' '}
                <strong className="text-[15px] font-bold" style={{ color: entry.nilai !== null ? 'var(--ok-tinta)' : 'var(--redup)' }}>
                  {entry.nilai !== null ? entry.nilai : '—'}
                </strong>
              </span>
              <span
                className="px-2 py-0.5 rounded-[6px] text-[12px] font-semibold"
                style={{ background: 'var(--permukaan-halus)', color: 'var(--tinta)' }}
              >
                {pct}%
              </span>
            </div>
          </div>

          {entry.catatan_koreksi && (
            <div
              className="p-2.5 rounded-[10px] text-[12px] flex items-start gap-2"
              style={{ background: 'var(--peringatan-lembut)', color: 'var(--tinta)' }}
            >
              <SikapIcon name="warning" size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--peringatan-tinta)' }} />
              <div>
                <span className="font-medium block text-[11.5px]" style={{ color: 'var(--peringatan-tinta)' }}>Catatan perbaikan</span>
                {entry.catatan_koreksi}
              </div>
            </div>
          )}
        </div>

        {/* ─── Desktop Content (>= md screen — format label Rencana Kinerja & Kegiatan, Capaian disembunyikan) ─── */}
        <div className="hidden md:flex flex-col flex-1 min-w-0 justify-center">
          <div className="grid grid-cols-[128px_1fr] gap-x-4 gap-y-1.5 items-baseline">
            <p className="text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
              Rencana Kinerja
            </p>
            <p className="text-[15.5px] font-bold leading-snug tracking-[-0.01em]" style={{ color: 'var(--tinta)' }}>
              {rkLabel}
            </p>

            <p className="text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
              Kegiatan
            </p>
            <p className="text-[14px] font-normal leading-relaxed" style={{ color: 'var(--sekunder)' }}>
              {entry.kegiatan || '—'}
            </p>
          </div>

          {entry.catatan_koreksi && (
            <div
              className="mt-2.5 p-2.5 rounded-[10px] text-[12.5px] flex items-start gap-2"
              style={{ background: 'var(--peringatan-lembut)', color: 'var(--tinta)' }}
            >
              <SikapIcon name="warning" size={14} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--peringatan-tinta)' }} />
              <span>{entry.catatan_koreksi}</span>
            </div>
          )}
        </div>

        {/* Nilai SKP, Progres & Bukti Dukung (Desktop — tanpa tombol Detail) */}
        <div className="hidden md:flex items-center gap-6 flex-shrink-0 self-center">
          <div className="text-right min-w-[64px]">
            <p className="text-[12.5px] font-semibold leading-none" style={{ color: 'var(--sekunder)' }}>Nilai</p>
            <p
              className="angka-tabular text-[22px] font-bold leading-none mt-1.5"
              style={{ color: entry.nilai !== null ? 'var(--ok-tinta)' : 'var(--redup)' }}
            >
              {entry.nilai !== null ? entry.nilai : '—'}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5 min-w-[100px]">
            <span className="angka-tabular text-[13.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
              {pct}%
            </span>
            <div className="w-24 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--kontrol)' }}>
              <div
                className={`h-full rounded-full progress-bar ${progressClass}`}
                style={{ width: `${pct}%` }}
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              />
            </div>
          </div>

          {entry.data_dukung && (
            <div className="flex-shrink-0" onClick={(e) => e.stopPropagation()}>
              <DataDukungLink value={entry.data_dukung} />
            </div>
          )}
        </div>
      </div>

      {/* ── Expanded detail (Capaian + metadata lengkap) ── */}
      {expanded && (
        <div
          className="card-expanded-content border-t px-5 py-4 space-y-4"
          style={{ borderColor: 'var(--garis)', background: 'var(--permukaan-halus)' }}
        >
          <div>
            <p className="text-[12px] font-medium mb-1" style={{ color: 'var(--redup)' }}>Capaian</p>
            <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--tinta)' }}>
              {entry.capaian || '—'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t" style={{ borderColor: 'var(--garis)' }}>
            <div>
              <p className="text-[12px] font-medium mb-0.5" style={{ color: 'var(--redup)' }}>Tanggal</p>
              <p className="angka-tabular text-[13px] font-medium" style={{ color: 'var(--tinta)' }}>
                {formatDate(entry.tanggal_mulai)}
                {entry.tanggal_selesai && entry.tanggal_selesai !== entry.tanggal_mulai && (
                  <> – {formatDate(entry.tanggal_selesai)}</>
                )}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium mb-0.5" style={{ color: 'var(--redup)' }}>Waktu</p>
              <p className="angka-tabular text-[13px] font-medium" style={{ color: 'var(--tinta)' }}>
                {formatTime(entry.jam_mulai)} – {formatTime(entry.jam_selesai)}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium mb-0.5" style={{ color: 'var(--redup)' }}>No. baris</p>
              <p className="angka-tabular text-[13px] font-medium" style={{ color: 'var(--tinta)' }}>#{entry.row_number}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Skeleton entry card ────────────────────────────────────
function EntryCardSkeleton() {
  return (
    <div className="activity-card p-5">
      <div className="flex items-start gap-4">
        <div className="skeleton w-16 h-20 rounded-xl hidden sm:block flex-shrink-0" />
        <div className="flex items-start gap-3 flex-1">
          <div className="skeleton w-10 h-10 rounded-xl flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-24 rounded" />
            <div className="skeleton h-4 w-48 rounded" />
            <div className="skeleton h-3 w-20 rounded" />
            <div className="skeleton h-4 w-36 rounded" />
          </div>
        </div>
        <div className="flex flex-col gap-2 items-end hidden md:flex">
          <div className="skeleton h-3 w-14 rounded" />
          <div className="skeleton h-2.5 w-28 rounded-full" />
        </div>
        <div className="flex flex-col gap-2 items-end">
          <div className="skeleton h-6 w-24 rounded-full" />
          <div className="skeleton h-6 w-16 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────
export default function CKPDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [user, authLoading, router]);

  const { data, isPending: queryPending, error: queryError, refetch } = useQuery({
    queryKey: ['ckp-detail', id],
    queryFn: () =>
      runSafeRead(async (supabase, signal) => {
        if (!id) throw new Error("Missing ID");

        const [uploadRes, entriesRes, approvalsRes] = await Promise.all([
          supabase.from('ckp_uploads').select('*').eq('id', id).abortSignal(signal).single(),
          supabase.from('ckp_entries').select('*').eq('upload_id', id).order('row_number').abortSignal(signal),
          supabase.from('approvals').select('*, reviewer:reviewer_id(full_name)').eq('upload_id', id).order('created_at', { ascending: false }).abortSignal(signal),
        ]);

        if (uploadRes.error) throw new Error(uploadRes.error.message);

        return {
          upload: uploadRes.data as CKPUpload,
          entries: (entriesRes.data as CKPEntry[]) || [],
          approvals: (approvalsRes.data || []).map((a: Record<string, unknown>) => ({
            ...a, reviewer: a.reviewer as User | undefined,
          })) as Approval[],
        };
      }),
    enabled: !!user && !authLoading && !!id,
    networkMode: 'always',
    staleTime: 1000 * 60 * 5, // 5 minutes
    // Show previous cached data while background-refetching — prevents skeleton flash
    placeholderData: keepPreviousData,
    retry: false,
  });

  // KEY FIX: Only show skeleton when there is genuinely NO data.
  // With keepPreviousData, React Query keeps old data during background refetch
  // but isPending remains true — so `!!user && queryPending` would wrongly
  // show a skeleton over perfectly good cached data.
  const loading = authLoading || (!data && queryPending);

  const upload = data?.upload || null;
  const entries: CKPEntry[] = data?.entries || [];
  const approvals: Approval[] = data?.approvals || [];

  const handleExport = async () => {
    if (!upload || !user) return;
    await exportToExcel({ upload, entries, user });
    toast.success('File Excel berhasil diunduh');
  };

  const handleDelete = async () => {
    if (!upload) return;
    if (!window.confirm('Apakah Anda yakin ingin menghapus data CKP ini? Semua entri kegiatan akan ikut terhapus permanen.')) {
      return;
    }
    
    setIsDeleting(true);
    const toastId = toast.loading('Menghapus CKP...');
    try {
      const res = await deleteCkpUploadAction(upload.id);
      if (res.success) {
        toast.success('CKP berhasil dihapus', { id: toastId });
        queryClient.invalidateQueries({ queryKey: ['pegawai-uploads'] });
        router.push('/pegawai'); // redirect back to dashboard
      } else {
        toast.error(res.error || 'Gagal menghapus', { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || 'Terjadi kesalahan', { id: toastId });
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter + pagination
  const filteredEntries = useMemo(() => {
    if (!searchQuery.trim()) return entries;
    const q = searchQuery.toLowerCase();
    return entries.filter(e =>
      e.kegiatan?.toLowerCase().includes(q) ||
      e.rencana_kinerja?.toLowerCase().includes(q) ||
      e.capaian?.toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);


  const pagedEntries = filteredEntries;

  const completedCount = entries.filter(e => e.progres >= 100).length;
  const dataDukungCount = entries.filter(e => e.data_dukung && e.data_dukung.trim()).length;
  const avgPct = Math.min(upload?.avg_progres || 0, 100);

  const error = queryError ? queryError.message : null;

  // Error state
  if (error && !loading && !upload) {
    return (
      <>
        <Header />
        <div className="p-8 max-w-md mx-auto text-center py-24">
          <div className="w-14 h-14 mx-auto mb-4 rounded-xl flex items-center justify-center" style={{ background: 'var(--sand-subtle)' }}>
            <WifiOff className="h-6 w-6" style={{ color: 'var(--text-tertiary)' }} />
          </div>
          <h3 className="text-base font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Gagal Memuat Data</h3>
          <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ background: 'var(--text-primary)', color: 'var(--bg-base)' }}
          >
            <RefreshCw className="h-4 w-4" /> Coba Lagi
          </button>
        </div>
      </>
    );
  }

  // Loading
  if (loading) {
    return (
      <>
        <Header />
        <div className="p-5 lg:p-8 max-w-6xl mx-auto space-y-6">
          <div className="skeleton h-4 w-32 rounded" />
          <div className="skeleton h-12 w-64 rounded-xl" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
          </div>
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => <EntryCardSkeleton key={i} />)}
          </div>
        </div>
      </>
    );
  }

  if (!upload) {
    return (
      <>
        <Header />
        <div className="p-5 lg:p-8 max-w-6xl mx-auto text-center py-20">
          <p style={{ color: 'var(--text-secondary)' }}>CKP tidak ditemukan.</p>
          <button onClick={() => router.back()} className="btn-secondary mt-4">
            <ArrowLeft size={14} /> Kembali
          </button>
        </div>
      </>
    );
  }

  const canReupload = upload.status === 'draft' || upload.status === 'revision_required';
  const bulanNama = getBulanName(upload.bulan);

  // Status efektif untuk memastikan jika belum dinilai semua tidak berstatus 'Sudah Dinilai'
  const isFullyScored = entries.length > 0 && entries.every(e => e.nilai !== null);
  const effectiveStatus = (upload.status === 'scored' && !isFullyScored)
    ? 'submitted'
    : (upload.status === 'submitted' && isFullyScored)
    ? 'scored'
    : upload.status;

  return (
    <>
      <Header />
      <div className="px-5 sm:px-6 lg:px-9 xl:px-10 py-6 space-y-6 page-enter">

        {/* ── Page header ───────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            {/* Title + status */}
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.025em] leading-tight" style={{ color: 'var(--tinta)' }}>
                CKP {bulanNama} {upload.tahun}
              </h2>
              <UploadBadge status={effectiveStatus} />
              {upload.version > 1 && (
                <span className="badge-pill badge-draft">v{upload.version}</span>
              )}
              {upload.source === 'ckp-app' && (
                <span className="badge-pill badge-draft" title="Dikirim dari aplikasi CKP App">CKP App</span>
              )}
            </div>

            {/* Meta */}
            <p className="angka-tabular text-[12.5px] mt-1.5" style={{ color: 'var(--redup)' }}>
              Diunggah {formatDateTime(upload.uploaded_at)}
              {upload.approved_at && <> — Diperbarui {formatDateTime(upload.approved_at)}</>}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={handleExport} className="btn-primary">
              <SikapIcon name="download" size={14} />
              <span>Export Excel</span>
            </button>
            {canReupload && (
              <>
                <Link href="/pegawai/upload" prefetch={true} className="btn-secondary">
                  <SikapIcon name="refresh" size={14} />
                  <span>Upload ulang</span>
                </Link>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="btn-secondary"
                  style={{ color: 'var(--bahaya-tinta)', borderColor: 'var(--bahaya)' }}
                >
                  <SikapIcon name="trash" size={14} />
                  <span>{isDeleting ? 'Menghapus…' : 'Hapus CKP'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── Catatan pimpinan ──────────────────────── */}
        {upload.catatan_pimpinan && (
          <div
            className="flex items-start gap-3 p-4 rounded-[14px]"
            style={{ background: 'var(--peringatan-lembut)' }}
            role="alert"
          >
            <SikapIcon name="warning" size={16} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--peringatan-tinta)' }} />
            <div>
              <p className="text-[13px] font-semibold" style={{ color: 'var(--peringatan-tinta)' }}>Catatan pimpinan</p>
              <p className="text-[13px] mt-0.5" style={{ color: 'var(--tinta)' }}>{upload.catatan_pimpinan}</p>
            </div>
          </div>
        )}

        {/* Rejected alert */}
        {upload.status === 'rejected' && (
          <div
            className="flex items-start gap-3 p-4 rounded-[14px]"
            style={{ background: 'var(--bahaya-lembut)' }}
            role="alert"
          >
            <SikapIcon name="error" size={17} className="mt-0.5 flex-shrink-0" style={{ color: 'var(--bahaya-tinta)' }} />
            <div className="flex-1">
              <p className="text-[13px] font-semibold" style={{ color: 'var(--bahaya-tinta)' }}>CKP ditolak</p>
              <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--tinta)' }}>
                Perbaiki berkas CKP lalu unggah ulang.
              </p>
            </div>
            <Link href="/pegawai/upload" prefetch={true} className="btn-primary !h-8 !text-[12.5px]" style={{ background: 'var(--bahaya)', color: 'var(--on-solid)' }}>
              Upload ulang
            </Link>
          </div>
        )}

        {/* ── KPI Cards (ringkas tanpa sub-teks pengisi) ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KPICard icon={<SikapIcon name="file" size={17} />} value={upload.total_entries} label="Total kegiatan" />
          <KPICard icon={<SikapIcon name="trend" size={17} />} value={`${avgPct.toFixed(0)}%`} label="Rata-rata progres" />
          <KPICard icon={<SikapIcon name="folder" size={17} />} value={dataDukungCount} label="Bukti dukung" />
          <KPICard icon={<SikapIcon name="star" size={17} />} value={upload.rata_rata_nilai ? upload.rata_rata_nilai.toFixed(1) : '—'} label="Rata-rata nilai" />
        </div>

        {/* ── Daftar Kegiatan ───────────────────────── */}
        <div>
          {/* Section header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: 'var(--tinta)' }}>
                {viewMode === 'calendar' ? 'Kalender kegiatan' : 'Daftar kegiatan'}
              </h3>
              {/* ── View mode toggle ── */}
              <div className="view-toggle" role="group" aria-label="Pilih tampilan">
                <button
                  type="button"
                  id="view-toggle-list"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  title="Tampilan daftar"
                  className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                >
                  <SikapIcon name="list" size={14} />
                  <span>Daftar</span>
                </button>
                <button
                  type="button"
                  id="view-toggle-calendar"
                  onClick={() => setViewMode('calendar')}
                  aria-pressed={viewMode === 'calendar'}
                  title="Tampilan kalender"
                  className={`view-toggle-btn ${viewMode === 'calendar' ? 'active' : ''}`}
                >
                  <SikapIcon name="calendar" size={14} />
                  <span>Kalender</span>
                </button>
              </div>
            </div>

            {/* Search & filter — only shown in list mode */}
            {viewMode === 'list' && (
              <div className="filter-bar">
                <div className="search-input">
                  <Search size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                  <input
                    type="search"
                    placeholder="Cari kegiatan..."
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); }}
                    aria-label="Cari kegiatan"
                  />
                </div>
                <button className="filter-btn" aria-label="Filter">
                  <SlidersHorizontal size={13} /> Filter
                </button>
              </div>
            )}
          </div>

          {/* ── Calendar View ─────────────────────── */}
          {viewMode === 'calendar' ? (
            <div
              className="rounded-2xl p-5"
              style={{ background: 'var(--card-bg)', border: '1px solid var(--border)' }}
            >
              <CalendarPreview
                bulan={upload.bulan}
                tahun={upload.tahun}
                entries={entries}
              />
            </div>
          ) : (
            /* ── List View ─────────────────────────── */
            pagedEntries.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-16 text-center rounded-2xl"
                style={{ background: 'var(--card-bg)', border: '1px dashed var(--border)' }}
              >
                <div className="text-3xl mb-3">📂</div>
                <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {searchQuery ? 'Tidak ada kegiatan ditemukan' : 'Belum ada kegiatan'}
                </p>
              </div>
            ) : (
              <div className="space-y-3 card-list">
                {pagedEntries.map((entry, i) => (
                  <EntryCard key={entry.id} entry={entry} index={i} />
                ))}
              </div>
            )
          )}

        </div>

        {/* ── Riwayat Review ────────────────────────── */}
        <div
          className="rounded-2xl overflow-hidden"
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border)' }}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
            <div className="flex items-center gap-2">
              <MessageSquare size={16} style={{ color: 'var(--text-secondary)' }} />
              <h4 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Riwayat Review
              </h4>
            </div>
          </div>
          <div className="px-5 py-4">
            <ApprovalHistory approvals={approvals} />
          </div>
        </div>

      </div>
    </>
  );
}