'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BULAN } from '@/lib/ckp-builder/parser.mjs';

const NAMA_BULAN = Object.values(BULAN).map((b) => b.nama);
const BULAN_PENDEK = NAMA_BULAN.map((n) => n.slice(0, 3));

function parseIso(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

function formatRentang(mulai: string, selesai: string) {
  const a = parseIso(mulai);
  if (!a) return '';
  const b = parseIso(selesai);
  if (!b || mulai === selesai) {
    return `${a.d} ${BULAN_PENDEK[a.m - 1]} ${a.y}`;
  }
  if (a.y === b.y && a.m === b.m) {
    return `${a.d}–${b.d} ${BULAN_PENDEK[a.m - 1]} ${a.y}`;
  }
  if (a.y === b.y) {
    return `${a.d} ${BULAN_PENDEK[a.m - 1]} – ${b.d} ${BULAN_PENDEK[b.m - 1]}`;
  }
  return `${a.d} ${BULAN_PENDEK[a.m - 1]} ${a.y} – ${b.d} ${BULAN_PENDEK[b.m - 1]} ${b.y}`;
}

type Props = {
  mulai: string;
  selesai: string;
  invalid?: boolean;
  onChange: (next: { tanggalMulai: string; tanggalSelesai: string }) => void;
};

/**
 * Pemilih tanggal / rentang tanggal yang ringkas untuk tabel draft.
 * Popover dirender di portal agar tidak terpotong oleh kontainer tabel.
 */
export function DateRangePicker({ mulai, selesai, invalid, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 256;
    const left = Math.min(Math.max(16, rect.left), window.innerWidth - width - 16);
    const up = rect.bottom + 210 > window.innerHeight && rect.top > 210;
    setPos({ left, top: up ? rect.top - 8 : rect.bottom + 8, up });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node) || buttonRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const label = formatRentang(mulai, selesai);
  const isMultiDay = Boolean(mulai && selesai && mulai !== selesai);

  function handleMulaiChange(nextMulai: string) {
    const singleBefore = !selesai || selesai === mulai;
    const nextSelesai = singleBefore || (nextMulai && selesai && nextMulai > selesai) ? nextMulai : selesai;
    onChange({ tanggalMulai: nextMulai, tanggalSelesai: nextSelesai });
  }

  function handleSelesaiChange(nextSelesai: string) {
    onChange({ tanggalMulai: mulai, tanggalSelesai: nextSelesai || mulai });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label="Ubah tanggal kegiatan"
        aria-expanded={open}
        className={cn(
          'flex w-full items-center justify-between gap-1.5 rounded-lg border bg-[var(--card-bg)] px-2.5 py-1.5 text-left text-[13px] transition-colors',
          invalid
            ? 'border-[var(--danger)] text-[var(--danger)]'
            : open
              ? 'border-[var(--primary)] text-[var(--text-primary)]'
              : 'border-[var(--sand-border)] text-[var(--text-primary)] hover:border-[var(--primary)]',
        )}
      >
        <span className={cn('truncate tabular-nums', !label && 'text-[var(--text-tertiary)]')}>
          {label || 'Pilih tanggal'}
        </span>
        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: 256,
              transform: pos.up ? 'translateY(-100%)' : undefined,
              zIndex: 60,
            }}
            className="space-y-3 rounded-xl border border-[var(--sand-border)] bg-[var(--card-bg)] p-3 shadow-lg"
          >
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[var(--text-secondary)]">Tanggal mulai</label>
              <input
                type="date"
                value={mulai}
                onChange={(e) => handleMulaiChange(e.target.value)}
                className="w-full rounded-lg border border-[var(--sand-border)] bg-[var(--bg-base)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--primary)]"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">Tanggal selesai</label>
                {isMultiDay && (
                  <button
                    type="button"
                    onClick={() => onChange({ tanggalMulai: mulai, tanggalSelesai: mulai })}
                    className="text-[11px] text-[var(--primary)] hover:underline"
                  >
                    Jadikan 1 hari
                  </button>
                )}
              </div>
              <input
                type="date"
                value={selesai}
                min={mulai || undefined}
                onChange={(e) => handleSelesaiChange(e.target.value)}
                className="w-full rounded-lg border border-[var(--sand-border)] bg-[var(--bg-base)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--primary)]"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[var(--primary)] px-3 py-1 text-xs font-medium text-[var(--on-primary)]"
              >
                Selesai
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Pemilih periode Bulan & Tahun berupa grid 3×4 dalam popover,
 * menggantikan native <select> panjang 36 item.
 */
export function PeriodPicker({
  bulan,
  tahun,
  disabled,
  onChange,
}: {
  bulan: number;
  tahun: number;
  disabled?: boolean;
  onChange: (nextBulan: number, nextTahun: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(tahun);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function toggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 256;
    const left = Math.min(Math.max(16, rect.right - width), window.innerWidth - width - 16);
    setPos({ left, top: rect.bottom + 8 });
    setViewYear(tahun);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node) || buttonRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  function pick(nextBulan: number) {
    setOpen(false);
    if (nextBulan !== bulan || viewYear !== tahun) {
      onChange(nextBulan, viewYear);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={toggle}
        aria-label="Periode CKP"
        aria-expanded={open}
        className={cn(
          'inline-flex w-full items-center justify-between gap-2.5 rounded-xl border bg-[var(--card-bg)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors disabled:opacity-50',
          open ? 'border-[var(--primary)]' : 'border-[var(--sand-border)] hover:border-[var(--primary)]',
        )}
      >
        <span className="inline-flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[var(--primary)]" />
          <span>
            {NAMA_BULAN[bulan - 1]} {tahun}
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 text-[var(--text-tertiary)] transition-transform', open && 'rotate-180')} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{ position: 'fixed', left: pos.left, top: pos.top, width: 256, zIndex: 60 }}
            className="rounded-2xl border border-[var(--sand-border)] bg-[var(--card-bg)] p-3 shadow-xl"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Tahun sebelumnya"
                onClick={() => setViewYear((y) => y - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--sand-subtle)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">{viewYear}</span>
              <button
                type="button"
                aria-label="Tahun berikutnya"
                onClick={() => setViewYear((y) => y + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--sand-subtle)] hover:text-[var(--text-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {BULAN_PENDEK.map((label, idx) => {
                const m = idx + 1;
                const active = m === bulan && viewYear === tahun;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => pick(m)}
                    className={cn(
                      'rounded-lg py-2 text-xs font-medium transition-colors',
                      active
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--sand-subtle)]',
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
