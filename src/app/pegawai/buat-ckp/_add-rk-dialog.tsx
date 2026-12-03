'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Check, ChevronDown, ClipboardPaste, Copy, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { addBuatCkpSubRkAction, type ParentRkPilihan, type SubRkPilihan } from '@/app/actions/buat-ckp';

type DropdownOption = { value: string; label: string };

/**
 * Dropdown kustom berbasis portal dengan pencarian & teks membungkus (wrap),
 * sehingga opsi panjang tidak melebar keluar layar seperti `<select>` bawaan.
 */
function SearchableDropdown({
  id,
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder = 'Cari…',
  disabled = false,
}: {
  id?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedLabel = useMemo(
    () => options.find((o) => o.value === value)?.label ?? '',
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const words = q.split(/\s+/);
    return options.filter((o) => {
      const l = o.label.toLowerCase();
      return words.every((w) => l.includes(w));
    });
  }, [options, query]);

  function openPanel() {
    if (disabled) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = rect.width;
    const left = Math.min(Math.max(16, rect.left), window.innerWidth - width - 16);
    const up = rect.bottom + 280 > window.innerHeight && rect.top > 280;
    setPos({ left, top: up ? rect.top - 6 : rect.bottom + 6, width, up });
    setQuery('');
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const close = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node) || buttonRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  return (
    <>
      <button
        id={id}
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors',
          'border-[var(--sand-border)] bg-[var(--card-bg)] text-[var(--text-primary)]',
          'hover:border-[var(--primary)]/50 focus:border-[var(--primary)] focus:outline-none',
          'disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-[var(--primary)]',
        )}
      >
        <span className={cn('leading-snug', !selectedLabel && 'text-[var(--text-secondary)]')}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown className={cn('mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform', open && 'rotate-180')} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            role="listbox"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                buttonRef.current?.focus();
              }
            }}
            style={{ left: pos.left, width: pos.width, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
            className="fixed z-[10000] flex max-h-[280px] flex-col overflow-hidden rounded-xl border border-[var(--sand-border)] bg-[var(--card-bg)] shadow-xl"
          >
            {options.length > 5 && (
              <div className="flex items-center gap-2 border-b border-[var(--sand-border)] px-3">
                <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-10 w-full bg-transparent text-sm text-[var(--text-primary)] outline-none"
                />
              </div>
            )}
            <div className="overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--text-secondary)]">Tidak ada pilihan yang cocok.</div>
              ) : (
                filtered.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        buttonRef.current?.focus();
                      }}
                      className={cn(
                        'flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm leading-snug transition-colors',
                        active
                          ? 'bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] font-medium text-[var(--primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--sand-subtle)]',
                      )}
                    >
                      <Check className={cn('mt-0.5 h-4 w-4 shrink-0', active ? 'text-[var(--primary)]' : 'opacity-0')} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  initialName: string;
  parentRks: ParentRkPilihan[];
  tahun: number;
  onCreated: (subRk: SubRkPilihan) => void;
};

/**
 * Dialog untuk menulis/menambahkan Sub-RK baru langsung dari halaman Buat CKP,
 * lengkap dengan instruksi agar nama RK disalin persis dari aplikasi KipApp.
 */
export function AddRkDialog({ open, onClose, initialName, parentRks, tahun, onCreated }: Props) {
  const [nama, setNama] = useState(initialName);

  const teamOptions = useMemo<DropdownOption[]>(() => {
    const unique = [...new Set(parentRks.map((rk) => rk.tim_kerja?.trim() || 'Lainnya'))].sort((a, b) => a.localeCompare(b, 'id'));
    return unique.map((t) => ({ value: t, label: t }));
  }, [parentRks]);

  const [selectedTeam, setSelectedTeam] = useState(() => (teamOptions.length === 1 ? teamOptions[0].value : ''));

  const rkOptions = useMemo<DropdownOption[]>(() => {
    if (!selectedTeam) return [];
    return parentRks
      .filter((rk) => (rk.tim_kerja?.trim() || 'Lainnya') === selectedTeam)
      .map((rk) => ({ value: rk.id, label: rk.rencana_kinerja }));
  }, [parentRks, selectedTeam]);

  const [rkId, setRkId] = useState(() => (rkOptions.length === 1 ? rkOptions[0].value : ''));
  const [saving, setSaving] = useState(false);

  function handleTeamChange(team: string) {
    setSelectedTeam(team);
    const matching = parentRks.filter((rk) => (rk.tim_kerja?.trim() || 'Lainnya') === team);
    setRkId(matching.length === 1 ? matching[0].id : '');
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = nama.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      toast.error('Masukkan nama Rencana Kinerja dari KipApp.');
      return;
    }
    if (!selectedTeam) {
      toast.error('Pilih Tim Kerja terlebih dahulu.');
      return;
    }
    if (!rkId) {
      toast.error('Pilih RK Ketua Tim (induk) terlebih dahulu.');
      return;
    }
    setSaving(true);
    const res = await addBuatCkpSubRkAction({ rkId, kegiatanNama: trimmed, tahun });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.alreadyExists ? 'RK sudah ada dan langsung diterapkan.' : 'RK baru berhasil ditambahkan dan diterapkan.');
    onCreated(res.subRk);
  }

  return (
    <Dialog open={open} onClose={() => !saving && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Tambah Rencana Kinerja (Sub-RK) Baru</DialogTitle>
          <DialogDescription>
            Tambahkan Rencana Kinerja yang belum tersedia di daftar pilihan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <DialogBody className="space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-[var(--primary)]/20 bg-[color-mix(in_srgb,var(--primary)_7%,transparent)] px-4 py-3 text-sm leading-relaxed">
              <Copy className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
              <p className="text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--primary)]">Salin dari KipApp:</span>{' '}
                Copy nama Rencana Kinerja langsung dari aplikasi <strong>KipApp</strong> agar huruf, spasi, dan tanda bacanya sama persis saat dimasukkan ke KipApp nanti.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="flex flex-col space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="buat-ckp-new-rk-name" className="text-sm font-medium text-[var(--text-primary)]">
                    Nama Rencana Kinerja (Sub-RK)
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text.trim()) setNama(text.trim());
                        else toast.info('Clipboard masih kosong.');
                      } catch {
                        toast.error('Izin clipboard ditolak browser. Gunakan Ctrl+V langsung.');
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--sand-border)] bg-[var(--sand-subtle)]/60 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    Tempel
                  </button>
                </div>
                <textarea
                  id="buat-ckp-new-rk-name"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  rows={3}
                  autoFocus
                  placeholder="Terlaksananya Kegiatan Survei Pola Konsumi Rumah Tangga (SPKRT)"
                  className="block min-h-[92px] w-full resize-none rounded-xl border border-[var(--sand-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] shadow-xs placeholder:text-[var(--text-tertiary)] transition-all focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15 focus:outline-none focus-visible:outline-none"
                />
                <p className="text-xs text-[var(--text-secondary)]">
                  Tekan <kbd className="rounded border border-[var(--sand-border)] bg-[var(--sand-subtle)] px-1 py-0.5 text-[11px]">Ctrl+V</kbd> atau klik <strong>Tempel</strong> setelah menyalin dari KipApp.
                </p>
              </div>

              <div>
                {parentRks.length === 0 ? (
                  <p className="rounded-xl border border-[var(--danger)]/30 bg-[color-mix(in_srgb,var(--danger)_6%,transparent)] p-3 text-xs text-[var(--danger)]">
                    Belum ada RK Ketua Tim aktif untuk tahun {tahun}. Hubungi admin SIKAP.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="buat-ckp-team" className="block text-sm font-medium text-[var(--text-primary)]">
                        1. Tim Kerja
                      </label>
                      <SearchableDropdown
                        id="buat-ckp-team"
                        value={selectedTeam}
                        options={teamOptions}
                        onChange={handleTeamChange}
                        placeholder="Pilih Tim Kerja…"
                        searchPlaceholder="Cari nama tim…"
                        disabled={saving}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="buat-ckp-parent-rk" className="block text-sm font-medium text-[var(--text-primary)]">
                        2. RK Ketua Tim / Induk (SIKAP)
                      </label>
                      <SearchableDropdown
                        id="buat-ckp-parent-rk"
                        value={rkId}
                        options={rkOptions}
                        onChange={setRkId}
                        placeholder={selectedTeam ? 'Pilih RK Ketua Tim di tim ini…' : 'Pilih Tim Kerja terlebih dahulu…'}
                        searchPlaceholder="Cari RK Ketua Tim…"
                        disabled={saving || !selectedTeam}
                      />
                      <p className="text-xs text-[var(--text-secondary)]">
                        Digunakan untuk mengelompokkan Sub-RK ini di bawah RK Ketua Tim saat penilaian di SIKAP.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving} disabled={parentRks.length === 0}>
              Simpan &amp; Terapkan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
