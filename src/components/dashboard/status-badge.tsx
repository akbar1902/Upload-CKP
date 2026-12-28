import React from 'react';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';
import type { UploadStatus } from '@/types/database';

const STATUS_META: Record<string, { label: string; cls: string; icon: SikapIconName }> = {
  submitted:         { label: 'Menunggu Review', cls: 'badge-submitted', icon: 'clock' },
  scored:            { label: 'Sudah Dinilai',   cls: 'badge-scored',    icon: 'star' },
  approved:          { label: 'Disetujui',       cls: 'badge-approved',  icon: 'check' },
  rejected:          { label: 'Ditolak',         cls: 'badge-rejected',  icon: 'error' },
  revision_required: { label: 'Perlu Revisi',    cls: 'badge-revision',  icon: 'warning' },
  draft:             { label: 'Draft',           cls: 'badge-draft',     icon: 'file' },
  superseded:        { label: 'Diganti (Arsip)', cls: 'badge-draft',     icon: 'archive' },
};

export const STATUS_CONFIG = {
  submitted:         { label: 'Menunggu Review', cls: 'badge-submitted', dot: 'var(--perhatian)' },
  scored:            { label: 'Sudah Dinilai',   cls: 'badge-scored',    dot: 'var(--aksen-tinta)' },
  approved:          { label: 'Disetujui',       cls: 'badge-approved',  dot: 'var(--ok)' },
  rejected:          { label: 'Ditolak',         cls: 'badge-rejected',  dot: 'var(--bahaya)' },
  revision_required: { label: 'Perlu Revisi',    cls: 'badge-revision',  dot: 'var(--bahaya)' },
  draft:             { label: 'Draft',           cls: 'badge-draft',     dot: 'var(--redup)' },
  superseded:        { label: 'Diganti (Arsip)', cls: 'badge-draft',     dot: 'var(--redup)' },
} as const;

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, cls: 'badge-draft', icon: 'file' as SikapIconName };

  return (
    <span className={`badge-pill ${meta.cls}`} role="status" aria-label={`Status: ${meta.label}`}>
      <SikapIcon name={meta.icon} size={13} />
      <span>{meta.label}</span>
    </span>
  );
}

export function StatusLabel({ status }: { status: UploadStatus | null }) {
  if (!status) {
    return (
      <span
        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-medium whitespace-nowrap"
        style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
      >
        Belum Lapor
      </span>
    );
  }

  const map: Record<UploadStatus, { label: string; bg: string; color: string }> = {
    draft:             { label: 'Draft',           bg: 'var(--permukaan-halus)',  color: 'var(--sekunder)' },
    submitted:         { label: 'Menunggu Review', bg: 'var(--perhatian-lembut)', color: 'var(--perhatian)' },
    scored:            { label: 'Sudah Dinilai',   bg: 'var(--aksen-lembut)',     color: 'var(--aksen-tinta)' },
    approved:          { label: 'Disetujui',       bg: 'var(--ok-lembut)',        color: 'var(--ok-tinta)' },
    rejected:          { label: 'Ditolak',         bg: 'var(--bahaya-lembut)',    color: 'var(--bahaya-tinta)' },
    revision_required: { label: 'Perlu Revisi',    bg: 'var(--bahaya-lembut)',    color: 'var(--bahaya-tinta)' },
    superseded:        { label: 'Diganti (Arsip)', bg: 'var(--permukaan-halus)',  color: 'var(--redup)' },
  };

  const s = map[status] ?? { label: status, bg: 'var(--permukaan-halus)', color: 'var(--sekunder)' };
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-medium whitespace-nowrap"
      style={{ background: s.bg, color: s.color }}
      role="status"
      aria-label={`Status: ${s.label}`}
    >
      {s.label}
    </span>
  );
}
