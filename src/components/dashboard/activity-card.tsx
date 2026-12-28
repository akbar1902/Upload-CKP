import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { formatDateTime } from '@/lib/utils';
import type { CKPUpload } from '@/types/database';
import { StatusBadge, STATUS_CONFIG } from './status-badge';
import { Collapsible } from '@/components/ui/collapsible';
import { deleteCkpUploadAction } from '@/app/actions/ckp';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const MONTH_ABBR = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_FULL = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function getProgressClass(pct: number): string {
  if (pct >= 100) return 'progress-green';
  if (pct >= 71)  return 'progress-blue';
  if (pct >= 31)  return 'progress-orange';
  return 'progress-gray';
}

export interface ActivityCardProps {
  upload: CKPUpload;
  onDeleteSuccess?: () => void;
}

export function ActivityCard({ upload, onDeleteSuccess }: ActivityCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const queryClient = useQueryClient();

  const handleDelete = async () => {
    const toastId = toast.loading('Menghapus CKP…');
    const previousUploads = queryClient.getQueryData(['pegawai-uploads', upload.user_id]);
    queryClient.setQueryData(['pegawai-uploads', upload.user_id], (old: CKPUpload[] | undefined) => {
      if (!old) return old;
      return old.filter((u) => u.id !== upload.id);
    });

    try {
      const res = await deleteCkpUploadAction(upload.id);
      if (res.success) {
        toast.success('CKP dihapus', { id: toastId });
        onDeleteSuccess?.();
      } else {
        throw new Error(res.error || 'Gagal menghapus CKP');
      }
    } catch (e: unknown) {
      queryClient.setQueryData(['pegawai-uploads', upload.user_id], previousUploads);
      const message = e instanceof Error ? e.message : 'Terjadi kesalahan saat menghapus';
      toast.error(message, { id: toastId });
    }
  };

  const canDelete = upload.status !== 'approved';
  const dt = new Date(upload.uploaded_at);
  const day = dt.getDate();
  const monthAbbr = MONTH_ABBR[upload.bulan] ?? '—';
  const weekday = WEEKDAYS[dt.getDay()];

  const pct = Math.min(upload.avg_progres || 0, 100);
  const progressClass = getProgressClass(pct);

  return (
    <div className="activity-card" aria-expanded={expanded}>
      <div className="flex items-center gap-3 sm:gap-4 p-4 sm:px-5 sm:py-4">
        <Link
          href={`/pegawai/ckp/${upload.id}`}
          prefetch={true}
          className="flex items-center gap-3.5 flex-1 min-w-0 group cursor-pointer"
        >
          <div className="date-block hidden sm:flex">
            <span className="day">{day}</span>
            <span className="month">{monthAbbr}</span>
            <span className="weekday">{weekday}</span>
          </div>

          <div className="min-w-0 flex-1">
            <p
              className="text-[14.5px] font-semibold leading-snug truncate transition-colors duration-150 group-hover:text-[var(--aksen-tinta)]"
              style={{ color: 'var(--tinta)' }}
            >
              CKP {MONTH_FULL[upload.bulan]} {upload.tahun}
              {upload.version > 1 && (
                <span
                  className="angka-tabular ml-2 text-[11px] font-medium px-1.5 py-0.5 rounded-[6px]"
                  style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
                >
                  v{upload.version}
                </span>
              )}
            </p>
            <p className="text-[12.5px] mt-0.5 truncate" style={{ color: 'var(--sekunder)' }}>
              {upload.file_name || 'Tanpa nama berkas'}
            </p>
            <p className="text-[11.5px] mt-0.5 sm:hidden" style={{ color: 'var(--redup)' }}>
              {formatDateTime(upload.uploaded_at)}
            </p>
          </div>
        </Link>

        {/* Progres */}
        <div className="hidden md:flex flex-col items-end gap-1.5 flex-shrink-0 min-w-[104px]">
          <div className="flex items-center gap-2 w-full justify-end">
            <span className="angka-tabular text-[13.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
              {pct.toFixed(0)}%
            </span>
          </div>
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
          <span className="angka-tabular text-[11.5px]" style={{ color: 'var(--redup)' }}>
            {upload.total_entries} kegiatan
          </span>
        </div>

        {/* Status + detail */}
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <StatusBadge status={upload.status} />
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="tombol-util !h-7 !px-2 !text-[12px]"
            aria-label={expanded ? 'Tutup rincian' : 'Buka rincian'}
            aria-expanded={expanded}
          >
            <SikapIcon name={expanded ? 'chevronUp' : 'chevronDown'} size={13} />
            <span className="hidden sm:inline">{expanded ? 'Tutup' : 'Rincian'}</span>
          </button>
        </div>
      </div>

      {/* Panel rincian datar (permukaan-halus, tanpa kartu bersarang) */}
      <Collapsible open={expanded}>
        <div
          className="border-t px-5 py-4 space-y-4"
          style={{ borderColor: 'var(--garis)', background: 'var(--permukaan-halus)' }}
        >
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--redup)' }}>Periode</p>
              <p className="text-[13px] font-medium mt-0.5" style={{ color: 'var(--tinta)' }}>
                {MONTH_FULL[upload.bulan]} {upload.tahun}
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--redup)' }}>Total kegiatan</p>
              <p className="angka-tabular text-[13px] font-medium mt-0.5" style={{ color: 'var(--tinta)' }}>
                {upload.total_entries} kegiatan
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--redup)' }}>Rata-rata progres</p>
              <p className="angka-tabular text-[13px] font-medium mt-0.5" style={{ color: 'var(--tinta)' }}>
                {pct.toFixed(0)}%
              </p>
            </div>
            <div>
              <p className="text-[12px] font-medium" style={{ color: 'var(--redup)' }}>Diunggah</p>
              <p className="angka-tabular text-[13px] font-medium mt-0.5" style={{ color: 'var(--tinta)' }}>
                {formatDateTime(upload.uploaded_at)}
              </p>
            </div>
          </div>

          {upload.file_name && (
            <div className="flex items-center gap-2 text-[12.5px]" style={{ color: 'var(--sekunder)' }}>
              <SikapIcon name="file" size={14} style={{ color: 'var(--aksen-tinta)' }} />
              <span className="truncate">{upload.file_name}</span>
            </div>
          )}

          {upload.catatan_pimpinan && (
            <div
              className="p-3 rounded-[10px]"
              style={{ background: 'var(--peringatan-lembut)', color: 'var(--tinta)' }}
            >
              <p className="text-[12px] font-medium mb-1" style={{ color: 'var(--peringatan-tinta)' }}>
                Catatan pimpinan
              </p>
              <p className="text-[13px] leading-relaxed">{upload.catatan_pimpinan}</p>
            </div>
          )}

          <div
            className="flex flex-row w-full items-center justify-between gap-3 pt-3 border-t"
            style={{ borderColor: 'var(--garis)' }}
          >
            <Link
              prefetch={true}
              href={`/pegawai/ckp/${upload.id}`}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium transition-opacity hover:opacity-75"
              style={{ color: 'var(--aksen-tinta)' }}
            >
              <span>Buka detail CKP</span>
              <SikapIcon name="arrowRight" size={13} />
            </Link>

            {canDelete &&
              (showConfirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] hidden sm:inline" style={{ color: 'var(--sekunder)' }}>
                    Hapus CKP ini?
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowConfirmDelete(false)}
                    className="btn-secondary !h-7 !px-2.5 !text-[12px] !rounded-[8px]"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] text-[12px] font-medium transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ background: 'var(--bahaya)', color: 'var(--on-solid)' }}
                  >
                    Hapus CKP
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] text-[12px] font-medium transition-opacity hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--bahaya-tinta)', background: 'var(--bahaya-lembut)' }}
                >
                  <SikapIcon name="trash" size={13} />
                  <span>Hapus</span>
                </button>
              ))}
          </div>
        </div>
      </Collapsible>
    </div>
  );
}

export function ActivityCardSkeleton() {
  return (
    <div className="activity-card p-4 sm:px-5">
      <div className="flex items-center gap-3.5">
        <div className="skeleton w-14 h-16 rounded-[12px] hidden sm:block" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-4 w-44 rounded-[6px]" />
          <div className="skeleton h-3 w-32 rounded-[6px]" />
        </div>
        <div className="hidden md:flex flex-col items-end gap-2">
          <div className="skeleton h-3.5 w-8 rounded-[6px]" />
          <div className="skeleton h-1.5 w-24 rounded-full" />
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="skeleton h-6 w-24 rounded-full" />
          <div className="skeleton h-5 w-14 rounded-[6px]" />
        </div>
      </div>
    </div>
  );
}

/**
 * Tabel Riwayat Upload CKP bergaya ringkas (ala Vestmark "Recent transactions"):
 * header lembut, ikon monokrom kalem, kolom Tanggal / Kegiatan / Progres / Status pil bertitik.
 */
export function ActivityTable({
  uploads,
  onDeleteSuccess,
}: {
  uploads: CKPUpload[];
  onDeleteSuccess?: (id: string) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (upload: CKPUpload) => {
    setDeletingId(upload.id);
    const toastId = toast.loading('Menghapus CKP…');
    const previousUploads = queryClient.getQueryData(['pegawai-uploads', upload.user_id]);
    queryClient.setQueryData(['pegawai-uploads', upload.user_id], (old: CKPUpload[] | undefined) => {
      if (!old) return old;
      return old.filter((u) => u.id !== upload.id);
    });

    try {
      const res = await deleteCkpUploadAction(upload.id);
      if (res.success) {
        toast.success('CKP dihapus', { id: toastId });
        setConfirmDeleteId(null);
        onDeleteSuccess?.(upload.id);
      } else {
        throw new Error(res.error || 'Gagal menghapus CKP');
      }
    } catch (e: unknown) {
      queryClient.setQueryData(['pegawai-uploads', upload.user_id], previousUploads);
      const message = e instanceof Error ? e.message : 'Terjadi kesalahan saat menghapus';
      toast.error(message, { id: toastId });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full">
      {/* Header berbentuk pil lembut tanpa kotak border luar */}
      <div
        className="grid grid-cols-[minmax(0,1.6fr)_auto_auto] sm:grid-cols-[minmax(0,1.6fr)_100px_86px_124px_164px] items-center gap-3 px-4 py-2.5 rounded-[12px] text-[12.5px] font-medium"
        style={{
          background: 'var(--kontrol)',
          color: 'var(--sekunder)',
        }}
      >
        <span>Periode</span>
        <span className="hidden sm:block text-right">Kegiatan</span>
        <span className="hidden sm:block text-right">Progres</span>
        <span className="text-right">Rata-rata nilai</span>
        <span className="text-right">Status</span>
      </div>

      {/* Baris menyatu tanpa border kanan-kiri, hanya dipisah garis horizontal */}
      <div>
        {uploads.map((upload) => {
          const dt = new Date(upload.uploaded_at);
          const dateText = `${dt.getDate()} ${MONTH_ABBR[dt.getMonth() + 1] ?? ''} ${dt.getFullYear()}`;
          const pct = Math.min(upload.avg_progres || 0, 100);
          const allRkScored =
            (upload.status === 'scored' || upload.status === 'approved') &&
            upload.rata_rata_nilai != null;
          const canDelete = upload.status !== 'approved';
          const isConfirming = confirmDeleteId === upload.id;
          const statusInfo =
            STATUS_CONFIG[upload.status as keyof typeof STATUS_CONFIG] ?? {
              label: upload.status,
              cls: 'badge-draft',
              dot: 'var(--redup)',
            };

          return (
            <div
              key={upload.id}
              role="button"
              tabIndex={0}
              onClick={() => router.push(`/pegawai/ckp/${upload.id}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  router.push(`/pegawai/ckp/${upload.id}`);
                }
              }}
              className="grid grid-cols-[minmax(0,1.6fr)_auto_auto] sm:grid-cols-[minmax(0,1.6fr)_100px_86px_124px_164px] items-center gap-3 px-4 py-3.5 cursor-pointer group transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--permukaan)_55%,transparent)]"
              style={{ borderBottom: '1px solid var(--garis)' }}
            >
              {/* Periode ringkas: ikon kalender polos + "November 2026" + tanggal upload di bawahnya */}
              <div className="flex items-center gap-3 min-w-0">
                <SikapIcon
                  name="calendar"
                  size={17}
                  className="opacity-70 flex-shrink-0"
                  style={{ color: 'var(--tinta)' }}
                />
                <div className="min-w-0">
                  <Link
                    href={`/pegawai/ckp/${upload.id}`}
                    prefetch={true}
                    onClick={(e) => e.stopPropagation()}
                    className="text-[14px] font-semibold leading-snug block truncate group-hover:text-[var(--aksen-tinta)] transition-colors"
                    style={{ color: 'var(--tinta)' }}
                  >
                    {MONTH_FULL[upload.bulan]} {upload.tahun}
                    {upload.version > 1 && (
                      <span
                        className="angka-tabular ml-2 text-[11px] font-medium px-1.5 py-0.5 rounded-[6px]"
                        style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
                      >
                        v{upload.version}
                      </span>
                    )}
                  </Link>
                  <p className="text-[12px] angka-tabular leading-snug mt-0.5 truncate" style={{ color: 'var(--redup)' }}>
                    Diunggah {dateText}
                  </p>
                </div>
              </div>

              {/* Kegiatan */}
              <div className="text-[13.5px] angka-tabular text-right whitespace-nowrap hidden sm:block" style={{ color: 'var(--sekunder)' }}>
                {upload.total_entries} kegiatan
              </div>

              {/* Progres */}
              <div className="text-[13.5px] font-medium angka-tabular text-right whitespace-nowrap hidden sm:block" style={{ color: 'var(--sekunder)' }}>
                {pct.toFixed(0)}%
              </div>

              {/* Rata-rata nilai (hanya tampil bila seluruh RK sudah dinilai) */}
              <div
                className="text-[14px] font-semibold angka-tabular text-right whitespace-nowrap"
                style={{ color: allRkScored ? 'var(--tinta)' : 'var(--redup)' }}
              >
                {allRkScored ? upload.rata_rata_nilai!.toFixed(1) : '—'}
              </div>

              {/* Status pil bertitik + hapus opsional */}
              <div
                className="flex items-center justify-end gap-1.5 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                {isConfirming ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="btn-secondary !h-7 !px-2.5 !text-[12px] !rounded-[8px]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === upload.id}
                      onClick={() => handleDelete(upload)}
                      className="inline-flex items-center h-7 px-2.5 rounded-[8px] text-[12px] font-medium cursor-pointer disabled:opacity-50"
                      style={{ background: 'var(--bahaya)', color: 'var(--on-solid)' }}
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <>
                    <span
                      className={`badge-pill ${statusInfo.cls}`}
                      role="status"
                      aria-label={`Status: ${statusInfo.label}`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ background: statusInfo.dot }}
                        aria-hidden="true"
                      />
                      <span>{statusInfo.label}</span>
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(upload.id)}
                        className="tombol-ikon !w-7 !h-7 opacity-60 hover:opacity-100"
                        title="Hapus CKP"
                        aria-label={`Hapus CKP ${MONTH_FULL[upload.bulan]} ${upload.tahun}`}
                      >
                        <SikapIcon name="trash" size={14} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ActivityTableSkeleton() {
  return (
    <div className="w-full">
      <div className="px-4 py-2.5 rounded-[12px]" style={{ background: 'var(--kontrol)' }}>
        <div className="skeleton h-3.5 w-32 rounded" />
      </div>
      <div>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 px-4 py-3.5"
            style={{ borderBottom: '1px solid var(--garis)' }}
          >
            <div className="flex items-center gap-3 flex-1">
              <div className="skeleton w-5 h-5 rounded" />
              <div className="skeleton h-4 w-36 rounded" />
            </div>
            <div className="skeleton h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
