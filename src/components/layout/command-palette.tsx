"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import type { Route } from 'next';
import { useTheme } from 'next-themes';
import { useAuth } from '@/hooks/use-auth';
import { runSafeRead } from '@/lib/supabase/read';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';

interface CommandPaletteContextType {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: boolean;
}

const CommandPaletteContext = createContext<CommandPaletteContextType>({
  open: () => {},
  close: () => {},
  toggle: () => {},
  isOpen: false,
});

export function useCommandPalette() {
  return useContext(CommandPaletteContext);
}

type CmdGroup = 'Navigasi' | 'Aksi' | 'Pegawai' | 'CKP';

interface CommandItem {
  id: string;
  group: CmdGroup;
  label: string;
  hint?: string;
  keywords?: string;
  icon: SikapIconName;
  run: () => void;
}

interface SearchUpload {
  id: string;
  bulan: number;
  tahun: number;
  status: string;
  file_name: string | null;
  user_id: string;
}

interface SearchUser {
  id: string;
  full_name: string;
  nip: string | null;
  unit_kerja: string | null;
  role: string;
}

const BULAN_FULL = [
  '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Menunggu Review',
  scored: 'Sudah Dinilai',
  approved: 'Disetujui',
  rejected: 'Ditolak',
  revision_required: 'Perlu Revisi',
  superseded: 'Diganti (Arsip)',
};

function scoreMatch(text: string, query: string): number {
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;
  let ti = 0;
  let matched = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found === -1) return 0;
    ti = found + 1;
    matched++;
  }
  return matched === q.length ? 30 : 0;
}

function highlight(text: string, query: string) {
  if (!query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark
        style={{
          background: 'var(--aksen-lembut)',
          color: 'var(--aksen-tinta)',
          borderRadius: 4,
          padding: '0 2px',
        }}
      >
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((o) => !o), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isK = typeof e.key === 'string' && e.key.toLowerCase() === 'k';
      if ((e.metaKey || e.ctrlKey) && isK) {
        e.preventDefault();
        setIsOpen((o) => !o);
      }
    };
    const onEvent = () => setIsOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('sikap:command-palette', onEvent);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('sikap:command-palette', onEvent);
    };
  }, []);

  const value = useMemo(
    () => ({ open, close, toggle, isOpen }),
    [open, close, toggle, isOpen]
  );

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
      {isOpen && <CommandPalette onClose={close} />}
    </CommandPaletteContext.Provider>
  );
}

/**
 * Pencarian cepat (Ctrl+K) — 0ms instant open/close sesuai Emil Kowalski Frequency Gate.
 */
function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [uploads, setUploads] = useState<SearchUpload[]>([]);
  const [people, setPeople] = useState<SearchUser[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const role = user?.role ?? 'anggota';
  const isPimpinan = role === 'pimpinan' || role === 'admin';
  const isKetua = role === 'ketua_tim' || isPimpinan;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (trigger && document.contains(trigger)) {
        requestAnimationFrame(() => trigger.focus());
      }
    };
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;

    const load = async () => {
      setLoadingData(true);
      try {
        const result = await runSafeRead(async (supabase) => {
          const uploadsQuery = supabase
            .from('ckp_uploads')
            .select('id, bulan, tahun, status, file_name, user_id')
            .order('tahun', { ascending: false })
            .order('bulan', { ascending: false })
            .limit(isPimpinan ? 150 : 60);

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const queries: any[] = [uploadsQuery];
          if (isPimpinan) {
            queries.push(
              supabase
                .from('users')
                .select('id, full_name, nip, unit_kerja, role')
                .order('full_name')
                .limit(300)
            );
          }

          const [upRes, usRes] = await Promise.all(queries);
          return {
            upData: (upRes?.data as SearchUpload[] | null) ?? [],
            usData: usRes ? ((usRes.data as SearchUser[] | null) ?? null) : null,
          };
        });

        if (cancelled) return;

        setUploads(isPimpinan ? result.upData : result.upData.filter((u) => u.user_id === user.id));
        if (result.usData) setPeople(result.usData);
      } catch {
        /* abaikan */
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, isPimpinan]);

  const go = useCallback(
    (href: string) => {
      onClose();
      router.push(href as Route);
    },
    [onClose, router]
  );

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    if (role === 'admin') {
      items.push(
        { id: 'nav-admin', group: 'Navigasi', label: 'Monitoring CKP', icon: 'monitoring', run: () => go('/admin') },
        { id: 'nav-pegawai-admin', group: 'Navigasi', label: 'Kepegawaian', keywords: 'user pegawai', icon: 'users', run: () => go('/admin/pegawai') },
        { id: 'nav-rk-admin', group: 'Navigasi', label: 'Rencana Kinerja', keywords: 'rk', icon: 'rk', run: () => go('/admin/rk') },
        { id: 'nav-export-admin', group: 'Navigasi', label: 'Evaluasi Penilaian', keywords: 'export pdf', icon: 'evaluasi', run: () => go('/admin/export-penilaian') },
        { id: 'nav-periode', group: 'Navigasi', label: 'Pengaturan Periode', keywords: 'kunci bulan', icon: 'lock', run: () => go('/admin/periode') },
        { id: 'nav-logs', group: 'Navigasi', label: 'Log Aktivitas', keywords: 'audit', icon: 'zap', run: () => go('/admin/logs') },
      );
    } else if (isPimpinan) {
      items.push(
        { id: 'nav-pimpinan', group: 'Navigasi', label: 'Dashboard Pimpinan', icon: 'dashboard', run: () => go('/pimpinan') },
        { id: 'nav-ketua', group: 'Navigasi', label: 'Dashboard Ketua Tim', icon: 'users', run: () => go('/ketua_tim') },
        { id: 'nav-monitoring-ckp', group: 'Navigasi', label: 'Monitoring CKP', keywords: 'monitoring ckp rekap pegawai', icon: 'monitoring', run: () => go('/monitoring') },
        { id: 'nav-data-pegawai', group: 'Navigasi', label: 'Data Pegawai', keywords: 'user', icon: 'users', run: () => go('/pimpinan/pegawai') },
        { id: 'nav-export', group: 'Navigasi', label: 'Evaluasi Penilaian', keywords: 'export pdf', icon: 'evaluasi', run: () => go('/admin/export-penilaian') },
        { id: 'nav-monitoring', group: 'Navigasi', label: 'Monitoring Penilaian', keywords: 'tunggakan', icon: 'users', run: () => go('/pimpinan/monitoring-penilaian') },
        { id: 'nav-approval', group: 'Navigasi', label: 'Persetujuan Cepat', keywords: 'approve', icon: 'check', run: () => go('/pimpinan/approval') },
        { id: 'nav-rk', group: 'Navigasi', label: 'Rencana Kinerja', keywords: 'rk', icon: 'rk', run: () => go('/rencana_kinerja') },
      );
    } else if (isKetua) {
      items.push(
        { id: 'nav-ketua', group: 'Navigasi', label: 'Dashboard Ketua Tim', icon: 'users', run: () => go('/ketua_tim') },
        { id: 'nav-pegawai', group: 'Navigasi', label: 'Dashboard Anggota', icon: 'dashboard', run: () => go('/pegawai') },
        { id: 'nav-monitoring-ckp', group: 'Navigasi', label: 'Monitoring CKP', keywords: 'monitoring ckp rekap pegawai', icon: 'monitoring', run: () => go('/monitoring') },
        { id: 'nav-buat', group: 'Navigasi', label: 'Buat CKP', keywords: 'draf baru', icon: 'buatCkp', run: () => go('/pegawai/buat-ckp') },
        { id: 'nav-upload', group: 'Navigasi', label: 'Upload CKP', keywords: 'unggah excel', icon: 'upload', run: () => go('/pegawai/upload') },
        { id: 'nav-evaluasi', group: 'Navigasi', label: 'Evaluasi Penilaian', keywords: 'export pdf', icon: 'evaluasi', run: () => go('/pegawai/evaluasi-penilaian') },
        { id: 'nav-rk', group: 'Navigasi', label: 'Rencana Kinerja', keywords: 'rk', icon: 'rk', run: () => go('/rencana_kinerja') },
      );
    } else {
      items.push(
        { id: 'nav-pegawai', group: 'Navigasi', label: 'Dashboard Anggota', icon: 'dashboard', run: () => go('/pegawai') },
        { id: 'nav-monitoring-ckp', group: 'Navigasi', label: 'Monitoring CKP', keywords: 'monitoring ckp rekap pegawai', icon: 'monitoring', run: () => go('/monitoring') },
        { id: 'nav-buat', group: 'Navigasi', label: 'Buat CKP', keywords: 'draf baru', icon: 'buatCkp', run: () => go('/pegawai/buat-ckp') },
        { id: 'nav-upload', group: 'Navigasi', label: 'Upload CKP', keywords: 'unggah excel', icon: 'upload', run: () => go('/pegawai/upload') },
        { id: 'nav-evaluasi', group: 'Navigasi', label: 'Evaluasi Penilaian', keywords: 'export pdf', icon: 'evaluasi', run: () => go('/pegawai/evaluasi-penilaian') },
        { id: 'nav-rk', group: 'Navigasi', label: 'Rencana Kinerja', keywords: 'rk', icon: 'rk', run: () => go('/rencana_kinerja') },
      );
    }

    items.push({
      id: 'nav-ckp-app',
      group: 'Navigasi',
      label: 'Automate CKP',
      keywords: 'automate ckp integrasi unduh download extension kipapp panduan hubungkan',
      icon: 'apps',
      run: () => go('/pegawai/integrasi'),
    });

    if (!isPimpinan) {
      items.push({
        id: 'act-upload', group: 'Aksi', label: 'Upload CKP baru', keywords: 'unggah excel tambah', icon: 'upload',
        run: () => go('/pegawai/upload'),
      });
    }
    items.push({
      id: 'act-theme', group: 'Aksi',
      label: resolvedTheme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap',
      keywords: 'tema dark light mode',
      icon: resolvedTheme === 'dark' ? 'sun' : 'moon',
      run: () => {
        setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
        onClose();
      },
    });
    items.push({
      id: 'act-password', group: 'Aksi', label: 'Ganti kata sandi', keywords: 'password sandi keamanan', icon: 'lock',
      run: () => {
        onClose();
        window.dispatchEvent(new Event('sikap:change-password'));
      },
    });
    items.push({
      id: 'act-refresh', group: 'Aksi', label: 'Muat ulang halaman', keywords: 'refresh reload', icon: 'refresh',
      run: () => {
        onClose();
        router.refresh();
      },
    });
    items.push({
      id: 'act-logout', group: 'Aksi', label: 'Keluar', keywords: 'logout sign out', icon: 'logout',
      run: () => void signOut(),
    });

    for (const p of people) {
      const subtitle = [p.nip ? `NIP ${p.nip}` : null, p.unit_kerja].filter(Boolean).join(' — ');
      items.push({
        id: `people-${p.id}`,
        group: 'Pegawai',
        label: p.full_name,
        hint: subtitle || undefined,
        keywords: `${p.full_name} ${p.nip ?? ''} ${p.unit_kerja ?? ''}`,
        icon: 'user',
        run: () => go(`/pimpinan/pegawai/${p.id}`),
      });
    }

    for (const u of uploads) {
      const period = `${BULAN_FULL[u.bulan] ?? u.bulan} ${u.tahun}`;
      const href = role === 'anggota' ? `/pegawai/ckp/${u.id}` : `/penilaian/${u.id}`;
      items.push({
        id: `upload-${u.id}`,
        group: 'CKP',
        label: `CKP ${period}`,
        hint: [STATUS_LABEL[u.status] ?? u.status, u.file_name].filter(Boolean).join(' — '),
        keywords: `${period} ${u.tahun} ${u.file_name ?? ''} ${STATUS_LABEL[u.status] ?? ''}`,
        icon: 'calendar',
        run: () => go(href),
      });
    }

    return items;
  }, [role, isPimpinan, isKetua, resolvedTheme, people, uploads, go, onClose, setTheme, signOut, router]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const withScore = commands
      .map((c) => {
        if (!q) {
          const base = c.group === 'Navigasi' ? 50 : c.group === 'Aksi' ? 40 : 20;
          return { c, s: base };
        }
        const s = Math.max(
          scoreMatch(c.label, q),
          scoreMatch(c.keywords ?? '', q),
          scoreMatch(c.hint ?? '', q)
        );
        return { c, s };
      })
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);

    if (!q) {
      const counts: Record<string, number> = {};
      return withScore
        .filter(({ c }) => {
          counts[c.group] = (counts[c.group] ?? 0) + 1;
          if (c.group === 'Pegawai' || c.group === 'CKP') return counts[c.group] <= 6;
          return true;
        })
        .map((x) => x.c);
    }
    return withScore.slice(0, 40).map((x) => x.c);
  }, [commands, query]);

  const grouped = useMemo(() => {
    const order: CmdGroup[] = ['Navigasi', 'Aksi', 'Pegawai', 'CKP'];
    const map = new Map<CmdGroup, CommandItem[]>();
    for (const item of filtered) {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group)!.push(item);
    }
    return order.filter((g) => map.has(g)).map((g) => ({ group: g, items: map.get(g)! }));
  }, [filtered]);

  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % Math.max(flat.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + flat.length) % Math.max(flat.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      flat[activeIndex]?.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const showEmpty = !loadingData && flat.length === 0;

  return createPortal(
    <div className="fixed inset-0 z-[400] flex items-start justify-center p-4 sm:pt-[12vh]">
      <div
        className="fixed inset-0"
        style={{ background: 'var(--scrim)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className="relative w-full max-w-[560px] rounded-[16px] overflow-hidden"
        style={{
          background: 'var(--permukaan)',
          border: '1px solid var(--garis-kuat)',
          boxShadow: 'var(--bayang-modal)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian cepat"
      >
        {/* Input */}
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: '1px solid var(--garis)' }}
        >
          <SikapIcon name="search" size={17} style={{ color: 'var(--redup)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Cari halaman, pegawai, periode CKP, atau aksi…"
            className="flex-1 bg-transparent outline-none text-[14px]"
            style={{ color: 'var(--tinta)', border: 'none' }}
            aria-label="Kata kunci pencarian"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd
            className="mono hidden sm:inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-medium"
            style={{
              background: 'var(--permukaan-halus)',
              color: 'var(--redup)',
              border: '1px solid var(--garis)',
            }}
          >
            Esc
          </kbd>
        </div>

        {/* Daftar hasil */}
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-2 px-2">
          {loadingData && flat.length === 0 ? (
            <div
              className="flex items-center gap-2 px-4 py-8 justify-center text-[13px]"
              style={{ color: 'var(--redup)' }}
            >
              Memuat data…
            </div>
          ) : showEmpty ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>
                Tidak ada hasil untuk “{query}”
              </p>
              <p className="text-[12.5px] mt-1" style={{ color: 'var(--redup)' }}>
                Coba kata kunci lain seperti nama pegawai atau periode.
              </p>
            </div>
          ) : (
            grouped.map(({ group, items }) => (
              <div key={group} className="mb-2 last:mb-0">
                <p
                  className="px-2.5 pt-1.5 pb-1 text-[12px] font-medium"
                  style={{ color: 'var(--redup)' }}
                >
                  {group}
                </p>
                {items.map((item) => {
                  const index = flat.indexOf(item);
                  const active = index === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-index={index}
                      onMouseMove={() => setActiveIndex(index)}
                      onClick={item.run}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-left"
                      style={{
                        background: active ? 'var(--permukaan-halus)' : 'transparent',
                        color: 'var(--tinta)',
                      }}
                      role="option"
                      aria-selected={active}
                    >
                      <span
                        className="w-7 h-7 rounded-[8px] flex items-center justify-center flex-shrink-0"
                        style={{
                          background: active ? 'var(--aksen-lembut)' : 'var(--permukaan-halus)',
                          color: active ? 'var(--aksen-tinta)' : 'var(--sekunder)',
                        }}
                        aria-hidden="true"
                      >
                        <SikapIcon name={item.icon} size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-medium truncate">
                          {highlight(item.label, query)}
                        </span>
                        {item.hint && (
                          <span
                            className="block text-[12px] truncate"
                            style={{ color: 'var(--redup)' }}
                          >
                            {item.hint}
                          </span>
                        )}
                      </span>
                      {active && (
                        <SikapIcon
                          name="enter"
                          size={14}
                          style={{ color: 'var(--aksen-tinta)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-2.5 text-[11.5px]"
          style={{ borderTop: '1px solid var(--garis)', color: 'var(--redup)' }}
        >
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd
                className="mono px-1 py-0.5 rounded-[5px] inline-flex items-center"
                style={{ background: 'var(--permukaan-halus)', border: '1px solid var(--garis)' }}
              >
                <SikapIcon name="arrowUp" size={10} />
              </kbd>
              <kbd
                className="mono px-1 py-0.5 rounded-[5px] inline-flex items-center"
                style={{ background: 'var(--permukaan-halus)', border: '1px solid var(--garis)' }}
              >
                <SikapIcon name="arrowDown" size={10} />
              </kbd>
              <span>navigasi</span>
            </span>
            <span className="hidden sm:flex items-center gap-1">
              <kbd
                className="mono px-1 py-0.5 rounded-[5px] inline-flex items-center"
                style={{ background: 'var(--permukaan-halus)', border: '1px solid var(--garis)' }}
              >
                <SikapIcon name="enter" size={10} />
              </kbd>
              <span>buka</span>
            </span>
          </span>
          <span style={{ color: 'var(--sekunder)' }}>SIKAP</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
