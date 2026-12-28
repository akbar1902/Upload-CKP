import React from 'react';
import Link from 'next/link';
import { SikapIcon } from '@/components/ui/sikap-icon';
import type { CKPUpload, User } from '@/types/database';
import { StatusLabel } from './status-badge';
import { Skeleton } from '@/components/ui/skeleton';

export interface PegawaiRow {
  user: User;
  upload: (CKPUpload & { user?: User }) | null;
}

export interface PegawaiCardProps {
  row: PegawaiRow;
  source?: string;
  bulan?: string | number;
  tahun?: number;
  readOnly?: boolean;
  hideScore?: boolean;
}

const GENERIC_UNIT_KERJA = new Set([
  'bps kabupaten belitung',
  'badan pusat statistik',
  'badan pusat statistik kabupaten belitung',
]);

function subtitleUnit(user: User): string {
  const unit = (user.unit_kerja || '').trim();
  if (unit && !GENERIC_UNIT_KERJA.has(unit.toLowerCase())) return unit;
  return user.nip || '—';
}

/**
 * Kartu pegawai datar 2 tingkat (nol kartu berbingkai di dalam kartu).
 */
export function PegawaiCard({ row, source, bulan, tahun, readOnly, hideScore }: PegawaiCardProps) {
  const { user, upload } = row;
  const initials = user.full_name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
  const avgProgres = upload?.avg_progres ?? 0;
  const totalEntries = upload?.total_entries ?? 0;
  const hasUpload = upload !== null;

  const barColor =
    avgProgres >= 80 ? 'var(--ok)' : avgProgres >= 50 ? 'var(--aksen-cerah)' : 'var(--peringatan)';

  const progressLabel =
    avgProgres >= 80 ? 'Sangat baik' : avgProgres >= 60 ? 'Baik' : avgProgres >= 40 ? 'Cukup' : null;

  const detailHref = hasUpload
    ? `/penilaian/${upload.id}${(() => {
        const q = new URLSearchParams();
        if (source) q.set('source', source);
        if (bulan !== undefined && bulan !== null) q.set('bulan', String(bulan));
        if (tahun) q.set('tahun', String(tahun));
        if (readOnly) q.set('readonly', '1');
        const str = q.toString();
        return str ? `?${str}` : '';
      })()}`
    : '';

  return (
    <div className="pegawai-card p-3.5 sm:p-4 flex flex-col gap-3.5">
      {/* Header kartu */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2.5">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-semibold flex-shrink-0"
          style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="flex-1 min-w-0 w-full">
          <div className="w-full flex items-start justify-between gap-2">
            <div className="min-w-0 w-full sm:w-auto">
              <p
                className="font-semibold text-[13.5px] leading-snug truncate"
                style={{ color: 'var(--tinta)' }}
                title={user.full_name}
              >
                {user.full_name}
              </p>
              <p className="text-[12px] mt-0.5 truncate" style={{ color: 'var(--redup)' }}>
                {subtitleUnit(user)}
              </p>
              <div className="mt-1.5 sm:hidden inline-block">
                <StatusLabel status={upload?.status ?? null} />
              </div>
            </div>
            <div className="hidden sm:block flex-shrink-0">
              <StatusLabel status={upload?.status ?? null} />
            </div>
          </div>
        </div>
      </div>

      {/* Pita angka datar (permukaan-halus, tanpa border bersarang) */}
      <div className="rounded-[12px] p-2.5 sm:p-3" style={{ background: 'var(--permukaan-halus)' }}>
        <div className={`grid ${hideScore ? 'grid-cols-2' : 'grid-cols-3'} gap-1 sm:gap-2 text-center`}>
          <div>
            <p className="text-[11px] font-medium mb-0.5 truncate" style={{ color: 'var(--redup)' }}>
              Kegiatan
            </p>
            <p className="angka-tabular text-[14px] sm:text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>
              {totalEntries}
            </p>
          </div>
          <div
            style={{
              borderLeft: '1px solid var(--garis)',
              borderRight: hideScore ? undefined : '1px solid var(--garis)',
            }}
          >
            <p className="text-[11px] font-medium mb-0.5 truncate" style={{ color: 'var(--redup)' }}>
              Capaian
            </p>
            <p
              className="angka-tabular text-[14px] sm:text-[15px] font-semibold"
              style={{
                color: hasUpload
                  ? avgProgres >= 80
                    ? 'var(--ok-tinta)'
                    : avgProgres >= 50
                      ? 'var(--aksen-tinta)'
                      : 'var(--tinta)'
                  : 'var(--redup)',
              }}
            >
              {hasUpload ? `${avgProgres.toFixed(0)}%` : '0%'}
            </p>
          </div>
          {!hideScore && (
            <div>
              <p className="text-[11px] font-medium mb-0.5 truncate" style={{ color: 'var(--redup)' }}>
                Skor
              </p>
              <p className="angka-tabular text-[14px] sm:text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>
                {hasUpload && upload.rata_rata_nilai != null ? upload.rata_rata_nilai.toFixed(1) : '—'}
              </p>
            </div>
          )}
        </div>

        {hasUpload && (
          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--kontrol)' }}>
              <div
                className="h-full rounded-full progress-bar"
                style={{ width: `${Math.min(avgProgres, 100)}%`, backgroundColor: barColor }}
              />
            </div>
            {progressLabel && (
              <span className="text-[11px] font-medium flex-shrink-0" style={{ color: 'var(--redup)' }}>
                {progressLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tombol aksi */}
      <div className="mt-auto">
        {hasUpload ? (
          <Link href={detailHref as never} prefetch={true} className="btn-secondary w-full !h-8 !text-[12.5px]">
            <span>Lihat detail</span>
            <SikapIcon name="arrowRight" size={13} />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="btn-secondary w-full !h-8 !text-[12.5px]"
            aria-disabled="true"
          >
            Belum ada data
          </button>
        )}
      </div>
    </div>
  );
}

export function PegawaiCardSkeleton() {
  return (
    <div className="pegawai-card p-4 flex flex-col gap-3.5">
      <div className="flex items-center gap-2.5">
        <Skeleton className="w-9 h-9 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-32 rounded-[6px]" />
          <Skeleton className="h-2.5 w-20 rounded-[6px]" />
        </div>
      </div>
      <Skeleton className="h-14 rounded-[12px]" />
      <Skeleton className="h-8 rounded-[10px]" />
    </div>
  );
}
