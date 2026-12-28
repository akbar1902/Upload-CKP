"use client";

import React, { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { runSafeRead } from '@/lib/supabase/read';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { Header } from '@/components/layout/header';
import { PeriodFilter } from '@/components/dashboard/period-filter';
import { FetchingBar, FetchingOverlay } from '@/components/dashboard/filter-loading';
import { usePeriodParams } from '@/hooks/use-period-params';
import { getDefaultPeriod, getBulanName } from '@/lib/utils';
import type { CKPUpload, User } from '@/types/database';
import { toast } from 'sonner';
import { approveAction } from '@/app/actions/penilaian';
import { rkGroupKey, isRkGroupScored, formatScore1 } from '@/lib/rk-scoring';
import {
  ArrowLeft, CheckCircle2, Search,
  RefreshCw, WifiOff, MessageSquare
} from 'lucide-react';
import { ApprovalModal } from '@/components/ckp/approval-modal';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import type { ApprovalAction } from '@/types/database';

// Baris daftar persetujuan: hasil transformasi query + gate penilaian.
type QuickApprovalRow = CKPUpload & { user: User; allScored: boolean; pendingRkCount: number };

export default function PimpinanQuickApprovalClient() {
  const { user: authUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const defaultPeriod = getDefaultPeriod(10);
  const currentMonth = defaultPeriod.bulan;
  const currentYear = defaultPeriod.tahun;

  const paramBulan = searchParams.get('bulan');
  const paramTahun = searchParams.get('tahun');
  const bulan: string | number = paramBulan && paramBulan.startsWith('T') ? paramBulan : (paramBulan ? parseInt(paramBulan) : currentMonth);
  const tahun = paramTahun ? parseInt(paramTahun) : currentYear;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUpload, setSelectedUpload] = useState<{ id: string, name: string, period: string } | null>(null);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  const setPeriod = usePeriodParams();

  // Ganti periode via native History API → tanpa round-trip RSC ke server.
  const setBulan = (b: string | number) => {
    setPeriod({ bulan: b, tahun });
  };

  const setTahun = (t: number) => {
    setPeriod({ bulan, tahun: t });
  };

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ['quick-approval', bulan, tahun],
    queryFn: () =>
      runSafeRead(async (supabase, signal) => {
        let uploadsQuery = supabase
          .from('ckp_uploads')
          .select('*, user:user_id(id, full_name, nip, unit_kerja)')
          .eq('tahun', tahun)
          .in('status', ['submitted', 'scored'])
          .order('uploaded_at', { ascending: true });

        if (typeof bulan === 'string' && bulan.startsWith('T')) {
          const triwulanMap: Record<string, number[]> = {
            'T1': [1, 2, 3], 'T2': [4, 5, 6], 'T3': [7, 8, 9], 'T4': [10, 11, 12]
          };
          uploadsQuery = uploadsQuery.in('bulan', triwulanMap[bulan] || []);
        } else {
          uploadsQuery = uploadsQuery.eq('bulan', bulan);
        }

        // 1. Fetch Uploads
        const { data: uploadsRes, error: uploadsErr } = await uploadsQuery.abortSignal(signal);
        if (uploadsErr) throw new Error(uploadsErr.message);

        const uploadsList = uploadsRes || [];
        if (uploadsList.length === 0) return [];

        const uploadIds = uploadsList.map((u: any) => u.id);

        // 2. Fetch entries to check which uploads are fully scored
        // We only need to check if there are any unscored entries per upload.
        // But because entries are grouped by rencana_kinerja, we can just fetch distinct rk with their nilais.
        // Fetching all entries' nilais for these uploads is safer than a huge join if done separately.
        const entriesData: any[] = [];
        const batchSize = 50;
        for (let i = 0; i < uploadIds.length; i += batchSize) {
          const batchIds = uploadIds.slice(i, i + batchSize);
          let from = 0;
          const limit = 999;
          while (true) {
            const { data: chunk, error: entriesErr } = await supabase
              .from('ckp_entries')
              .select('upload_id, rencana_kinerja, rk_ketua_tim_id, nilai')
              .in('upload_id', batchIds)
              .range(from, from + limit)
              .abortSignal(signal);

            if (entriesErr) throw new Error(entriesErr.message);
            if (chunk) entriesData.push(...chunk);
            if (!chunk || chunk.length <= limit) break;
            from += limit + 1;
          }
        }

        const entriesByUpload = new Map<string, any[]>();
        if (entriesData) {
           for (const e of entriesData) {
             if (!entriesByUpload.has(e.upload_id)) entriesByUpload.set(e.upload_id, []);
             entriesByUpload.get(e.upload_id)!.push(e);
           }
        }

        return uploadsList.map((u: any) => {
          const entries = entriesByUpload.get(u.id) || [];
          // Kelompokkan per Sub-RK (rkGroupKey): data baru via rk_ketua_tim_id
          // + nama sub-RK, data lama via nama. Satu grup lolos hanya bila
          // SEMUA entry-nya bernilai.
          const groups = new Map<string, { nilai: number | null }[]>();
          for (const e of entries) {
            const k = rkGroupKey(e);
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k)!.push({ nilai: e.nilai ?? null });
          }
          const groupValues = Array.from(groups.values());
          const pendingRkCount = groupValues.filter(g => !isRkGroupScored(g)).length;
          const allScored = groups.size > 0 && pendingRkCount === 0;

          return {
            ...u,
            user: u.user as User,
            allScored,
            pendingRkCount,
          };
        }) as QuickApprovalRow[];
      }),
    enabled: !!authUser && !authLoading,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const loading = authLoading || isPending;
  // Refetch di background (ganti periode / refresh) sementara data lama tetap tampil.
  const isFiltering = !loading && isFetching;
  const uploads = data || [];

  // Beri tahu pengguna bila pemuatan periode gagal (data lama tetap tampil).
  React.useEffect(() => {
    if (error) {
      toast.error('Gagal memuat data periode ini. Silakan coba lagi.', { id: 'period-fetch-error' });
    }
  }, [error]);

  const filteredUploads = useMemo(() => {
    if (!searchQuery.trim()) return uploads;
    const q = searchQuery.toLowerCase();
    return uploads.filter(u => 
      u.user?.full_name.toLowerCase().includes(q) ||
      u.user?.nip?.toLowerCase().includes(q) ||
      u.user?.unit_kerja?.toLowerCase().includes(q)
    );
  }, [uploads, searchQuery]);

  // Baris yang lolos gate "semua RK sudah dinilai" — sasaran bulk approve.
  const readyUploads = useMemo(() => filteredUploads.filter(u => u.allScored), [filteredUploads]);
  const readyCount = readyUploads.length;

  const handleApprove = async (uploadId: string, action: ApprovalAction, catatan: string) => {
    if (!authUser) return;
    setProcessingId(uploadId);
    setShowApprovalModal(false);

    // ── OPTIMISTIC UPDATE ──────────────────────────────────────────
    // Baris dikeluarkan dari daftar SEKETIKA (sebelum menunggu jaringan),
    // sehingga aksi terasa instan. Bila server menolak, daftar dikembalikan
    // ke kondisi semula (rollback) dan pesan error ditampilkan.
    const cacheKey = ['quick-approval', bulan, tahun];
    const previous = queryClient.getQueryData(cacheKey);
    queryClient.setQueryData(cacheKey, (old: unknown) => {
      if (!Array.isArray(old)) return old;
      return (old as Array<{ id: string }>).filter((u) => u.id !== uploadId);
    });

    try {
      const result = await approveAction(uploadId, action, catatan || '');
      if (!result.success) throw new Error(result.error);

      toast.success('CKP berhasil diproses!');
      // Invalidate dashboard to reflect changes
      queryClient.invalidateQueries({ queryKey: ['pimpinan-uploads'] });

    } catch (err: any) {
      // Rollback ke kondisi sebelum aksi
      if (previous !== undefined) queryClient.setQueryData(cacheKey, previous);
      toast.error(err.message || 'Gagal menyetujui CKP');
    } finally {
      setProcessingId(null);
      setSelectedUpload(null);
    }
  };

  // Bulk approve: hilangkan baris optimistis, proses berurutan lewat
  // approveAction(uploadId, 'approved', ''), lalu muat ulang data asli.
  const handleBulkApprove = async () => {
    if (!authUser || readyUploads.length === 0 || bulkProcessing) return;

    const targets = readyUploads.map(u => ({ id: u.id, name: u.user?.full_name || 'Pegawai' }));
    const targetIds = new Set(targets.map(t => t.id));

    setBulkProcessing(true);
    const toastId = toast.loading(`Menyetujui ${targets.length} CKP...`);

    // Tandai baris hilang optimistis dari cache daftar.
    queryClient.setQueryData<QuickApprovalRow[]>(['quick-approval', bulan, tahun], (old) => {
      if (!old) return old;
      return old.filter(u => !targetIds.has(u.id));
    });

    let success = 0;
    const failed: string[] = [];
    for (const target of targets) {
      try {
        const res = await approveAction(target.id, 'approved', '');
        if (res.success) {
          success += 1;
        } else {
          failed.push(target.name);
        }
      } catch {
        failed.push(target.name);
      }
    }

    if (failed.length === 0) {
      toast.success(`${success} CKP berhasil disetujui`, { id: toastId });
    } else if (success > 0) {
      toast.warning(`${success} CKP berhasil, ${failed.length} gagal disetujui: ${failed.join(', ')}`, {
        id: toastId,
        duration: 8000,
      });
    } else {
      toast.error('Gagal menyetujui semua CKP. Data dimuat ulang.', { id: toastId });
    }

    // Kembalikan data asli (baris yang gagal akan muncul lagi).
    queryClient.invalidateQueries({ queryKey: ['pimpinan-uploads'] });
    setBulkProcessing(false);
    setShowBulkConfirm(false);
    refetch();
  };

  const getPeriodName = (p: string | number) => {
    if (typeof p === 'string' && p.startsWith('T')) {
      const tMap: Record<string, string> = { 'T1': 'Triwulan I', 'T2': 'Triwulan II', 'T3': 'Triwulan III', 'T4': 'Triwulan IV' };
      return tMap[p] || p;
    }
    return getBulanName(p as number);
  };

  if (error && !loading && uploads.length === 0) {
    return (
      <>
        <Header />
        <div className="p-8 max-w-md mx-auto text-center py-24">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl flex items-center justify-center" style={{ background: 'var(--sand-subtle)' }}>
            <WifiOff className="h-7 w-7" style={{ color: 'var(--text-tertiary)' }} />
          </div>
          <h3 className="text-[17px] font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Gagal Memuat Data</h3>
          <p className="text-[14px] mb-6" style={{ color: 'var(--text-secondary)' }}>{error.message}</p>
          <button onClick={() => refetch()} className="btn-primary">
            <RefreshCw className="h-4 w-4" /> Coba Lagi
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <Header />
      <div className="relative px-5 sm:px-6 lg:px-8 py-5 space-y-6 page-enter">
        
        <FetchingBar show={isFiltering} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
            {getPeriodName(bulan)} {tahun}
          </span>
          <div className="flex items-center gap-2">
            <PeriodFilter bulan={bulan} tahun={tahun} onBulanChange={setBulan} onTahunChange={setTahun} />
            <button type="button" onClick={() => refetch()} className="filter-btn !px-2.5" title="Muat ulang" aria-label="Muat ulang">
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="search-input w-full md:w-80">
            <Search className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--redup)' }} />
            <input
              type="search"
              placeholder="Cari nama atau NIP pegawai…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari nama atau NIP pegawai"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowBulkConfirm(true)}
            disabled={readyCount === 0 || bulkProcessing}
            className="btn-primary md:ml-auto"
            title={readyCount === 0 ? 'Belum ada CKP yang seluruh RK-nya sudah dinilai' : `Setujui ${readyCount} CKP sekaligus`}
          >
            {bulkProcessing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            <span>Setujui semua siap ({readyCount})</span>
          </button>
        </div>

        <div className="permukaan relative overflow-hidden">
          <FetchingOverlay show={isFiltering} label={`Memuat ${getPeriodName(bulan)} ${tahun}…`} />
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px] text-left tabular-nums">
              <thead>
                <tr style={{ background: 'var(--permukaan-halus)', borderBottom: '1px solid var(--garis-kuat)' }}>
                  <th className="py-3 px-4 font-medium text-[12.5px]" style={{ color: 'var(--sekunder)' }}>Pegawai</th>
                  <th className="py-3 px-4 font-medium text-[12.5px] text-center" style={{ color: 'var(--sekunder)' }}>Rata-rata capaian</th>
                  <th className="py-3 px-4 font-medium text-[12.5px] text-center" style={{ color: 'var(--sekunder)' }}>Skor penilaian</th>
                  <th className="py-3 px-4 font-medium text-[12.5px] text-center" style={{ color: 'var(--sekunder)' }}>Aksi cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--garis)' }}>
                {loading && uploads.length === 0 ? (
                  [...Array(3)].map((_, i) => (
                    <tr key={i}>
                      <td className="py-4 px-4"><div className="skeleton h-9 w-48" /></td>
                      <td className="py-4 px-4"><div className="skeleton h-5 w-24 mx-auto" /></td>
                      <td className="py-4 px-4"><div className="skeleton h-5 w-16 mx-auto" /></td>
                      <td className="py-4 px-4"><div className="skeleton h-8 w-32 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredUploads.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center">
                      <CheckCircle2 className="h-7 w-7 mx-auto mb-2.5 opacity-35" style={{ color: 'var(--ok-tinta)' }} />
                      <p className="font-medium" style={{ color: 'var(--tinta)' }}>Semua sudah selesai</p>
                      <p className="text-[13px] mt-1" style={{ color: 'var(--sekunder)' }}>Tidak ada CKP yang menunggu persetujuan pada periode ini.</p>
                    </td>
                  </tr>
                ) : (
                  filteredUploads.map((upload) => (
                    <tr key={upload.id} className="table-row">
                      <td className="py-3 px-4">
                        <div className="font-medium" style={{ color: 'var(--tinta)' }}>{upload.user.full_name}</div>
                        <div className="text-[12px] mt-0.5" style={{ color: 'var(--redup)' }}>{upload.user.unit_kerja || upload.user.nip}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--kontrol)' }}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(upload.avg_progres || 0, 100)}%`, background: 'var(--ok)' }} />
                          </div>
                          <span className="font-medium">{Math.round(upload.avg_progres || 0)}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-semibold text-[14.5px]" style={{ color: upload.rata_rata_nilai != null ? 'var(--tinta)' : 'var(--redup)' }}>
                          {formatScore1(upload.rata_rata_nilai)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUpload({ id: upload.id, name: upload.user.full_name, period: `${getPeriodName(bulan)} ${tahun}` });
                                setShowApprovalModal(true);
                              }}
                              disabled={processingId === upload.id || !upload.allScored}
                              className="btn-primary !h-8 !px-3 !text-[12.5px] !rounded-[8px]"
                              title={!upload.allScored ? "Ketua tim belum selesai menilai semua RK" : "Proses persetujuan"}
                            >
                              {processingId === upload.id ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                              <span>Setujui</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => window.open(`/penilaian/${upload.id}`, '_blank')}
                              className="btn-secondary !h-8 !px-3 !text-[12.5px] !rounded-[8px]"
                              title="Lihat detail CKP di tab baru"
                            >
                              Detail
                            </button>
                          </div>
                          {!upload.allScored && (
                            <span className="text-[11.5px]" style={{ color: 'var(--redup)' }}>
                              {upload.pendingRkCount > 0
                                ? `${upload.pendingRkCount} RK belum dinilai`
                                : 'Penilaian RK belum lengkap'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
      
      {showApprovalModal && selectedUpload && (
        <ApprovalModal
          open={showApprovalModal}
          onClose={() => { setShowApprovalModal(false); setSelectedUpload(null); }}
          onSubmit={async (action: ApprovalAction, note: string) => {
            await handleApprove(selectedUpload.id, action, note);
          }}
          employeeName={selectedUpload.name}
          period={selectedUpload.period}
          defaultAction="approved"
        />
      )}

      <Dialog
        open={showBulkConfirm}
        onClose={() => { if (!bulkProcessing) setShowBulkConfirm(false); }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Setujui Semua yang Siap?</DialogTitle>
            <DialogDescription>
              {readyCount} CKP dengan seluruh RK sudah dinilai akan langsung disetujui.
              Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setShowBulkConfirm(false)}
              disabled={bulkProcessing}
              className="px-4 py-2 rounded-xl text-[13px] font-medium transition-colors disabled:opacity-50"
              style={{ background: 'var(--sand-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              onClick={handleBulkApprove}
              disabled={bulkProcessing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold text-white transition-all hover:brightness-95 disabled:opacity-60"
              style={{ background: 'var(--success)' }}
            >
              {bulkProcessing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {bulkProcessing ? 'Memproses...' : `Setujui ${readyCount} CKP`}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
