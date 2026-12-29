"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { runSafeRead } from '@/lib/supabase/read';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { User } from '@/types/database';
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronRight,
  Copy,
  Eye,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  createEmployee,
  deleteEmployee,
  replaceKetuaTimByTeam,
  resetPassword,
  toggleEmployeeStatus,
  updateEmployeeProfile,
} from '@/app/actions/admin';
import { toast } from 'sonner';

type PegawaiRow = User & { managed_teams?: string };
type FilterTab = 'semua' | 'aktif' | 'ketua_tim' | 'nonaktif';

interface ActionMenuState {
  user: PegawaiRow;
  top?: number;
  bottom?: number;
  right: number;
  trigger: HTMLButtonElement | null;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

interface ConfirmDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText: string;
  confirmVariant: 'destructive' | 'warning' | 'default';
  onConfirm: () => Promise<void>;
}

const ROLE_LABELS: Record<string, string> = {
  anggota: 'Pegawai',
  ketua_tim: 'Ketua Tim',
  pimpinan: 'Pimpinan',
  admin: 'Admin',
};

function getInitials(name: string) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getRolePillStyle(role: string) {
  if (role === 'ketua_tim' || role === 'pimpinan') {
    return { background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' };
  }
  if (role === 'admin') {
    return { background: 'var(--kontrol)', color: 'var(--tinta)' };
  }
  return { background: 'var(--permukaan-halus)', color: 'var(--sekunder)' };
}

function getAvatarStyle(role: string, active: boolean) {
  if (!active) {
    return { background: 'var(--permukaan-halus)', color: 'var(--redup)' };
  }
  if (role === 'ketua_tim' || role === 'pimpinan') {
    return { background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' };
  }
  if (role === 'admin') {
    return { background: 'var(--kontrol)', color: 'var(--tinta)' };
  }
  return { background: 'var(--permukaan-halus)', color: 'var(--sekunder)' };
}

function getSearchHint(u: PegawaiRow, rawQuery: string): string | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;
  if (u.full_name.toLowerCase().includes(q)) return null;
  if (u.jabatan && u.jabatan.toLowerCase().includes(q)) return u.jabatan;
  if (u.nip && u.nip.toLowerCase().includes(q)) return `NIP ${u.nip}`;
  if (u.email && u.email.toLowerCase().includes(q)) return u.email;
  if (u.golongan && u.golongan.toLowerCase().includes(q)) return u.golongan;
  if (u.managed_teams && u.managed_teams.toLowerCase().includes(q)) return `Tim ${u.managed_teams}`;
  if (u.unit_kerja && u.unit_kerja.toLowerCase().includes(q)) return u.unit_kerja;
  return null;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      return true;
    } catch {
      return false;
    }
  }
}

export default function AdminPegawaiClient({ initialUsers }: { initialUsers: User[] }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('semua');

  // Panel detail / edit pegawai (slide-over drawer kanan)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [drawerMode, setDrawerMode] = useState<'detail' | 'edit'>('detail');
  const [copiedField, setCopiedField] = useState<'nip' | 'email' | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  // Floating action menu (portal agar tidak terpotong overflow tabel)
  const [actionMenu, setActionMenu] = useState<ActionMenuState | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  // Modal tambah pegawai
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    nip: '',
    unit_kerja: '',
    role: 'anggota',
    jabatan: '',
    golongan: '',
  });

  // Form edit (inline di dalam drawer)
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState({
    id: '',
    full_name: '',
    nip: '',
    email: '',
    unit_kerja: '',
    role: 'anggota',
    jabatan: '',
    golongan: '',
  });

  // Modal ganti ketua tim
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [replaceTeam, setReplaceTeam] = useState('');
  const [replaceNewUserId, setReplaceNewUserId] = useState('');
  const [isReplacing, setIsReplacing] = useState(false);

  // Dialog konfirmasi
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Lanjutkan',
    confirmVariant: 'default',
    onConfirm: async () => {},
  });

  const { data: usersData, isPending, refetch } = useQuery({
    queryKey: ['admin-pegawai'],
    queryFn: () =>
      runSafeRead(async (supabase) => {
        const [{ data, error }, { data: profiles }, { data: mappings }] = await Promise.all([
          supabase.from('users').select('*').order('full_name'),
          supabase.from('employee_profiles').select('user_id, jabatan, golongan'),
          supabase
            .from('rk_ketua_tim_mapping')
            .select('ketua_tim_id, tim_kerja')
            .eq('is_active', true)
            .not('ketua_tim_id', 'is', null),
        ]);

        if (error) throw error;

        const fetched = (data as PegawaiRow[]) ?? [];
        const profileMap = new Map<string, { jabatan: string | null; golongan: string | null }>();
        (profiles || []).forEach((p: { user_id: string; jabatan: string | null; golongan: string | null }) => {
          profileMap.set(p.user_id, p);
        });

        fetched.forEach((u) => {
          const p = profileMap.get(u.id);
          if (p) {
            u.jabatan = p.jabatan;
            u.golongan = p.golongan;
          }
          if (mappings && u.role === 'ketua_tim') {
            const tims = mappings
              .filter((m: { ketua_tim_id: string | null; tim_kerja: string | null }) => m.ketua_tim_id === u.id)
              .map((m: { tim_kerja: string | null }) => m.tim_kerja)
              .filter(Boolean) as string[];
            if (tims.length > 0) {
              u.managed_teams = [...new Set(tims)].join(', ');
            }
          }
        });

        fetched.sort((a, b) => {
          const aActive = a.is_active !== false ? 1 : 0;
          const bActive = b.is_active !== false ? 1 : 0;
          if (aActive !== bActive) return bActive - aActive;
          return (a.full_name || '').localeCompare(b.full_name || '', 'id');
        });

        return fetched;
      }),
    initialData: initialUsers as PegawaiRow[],
    retry: false,
  });

  const { data: teamsData, refetch: refetchTeams } = useQuery({
    queryKey: ['admin-teams'],
    queryFn: () =>
      runSafeRead(async (supabase) => {
        const { data, error } = await supabase
          .from('rk_ketua_tim_mapping')
          .select('tim_kerja, ketua_tim_id')
          .eq('is_active', true);
        if (error) throw error;

        const byTeam = new Map<string, string | null>();
        (data || []).forEach((m: { tim_kerja: string | null; ketua_tim_id: string | null }) => {
          if (!m.tim_kerja) return;
          const existing = byTeam.get(m.tim_kerja);
          if (existing === undefined) byTeam.set(m.tim_kerja, m.ketua_tim_id ?? null);
          else if (!existing && m.ketua_tim_id) byTeam.set(m.tim_kerja, m.ketua_tim_id);
        });
        return Array.from(byTeam.entries())
          .map(([tim_kerja, ketua_tim_id]) => ({ tim_kerja, ketua_tim_id }))
          .sort((a, b) => a.tim_kerja.localeCompare(b.tim_kerja, 'id'));
      }),
    retry: false,
  });

  const users = useMemo(() => usersData || [], [usersData]);
  const teams = useMemo(() => teamsData || [], [teamsData]);

  const selectedUser = useMemo(
    () => (selectedUserId ? users.find((u) => u.id === selectedUserId) ?? null : null),
    [users, selectedUserId]
  );

  const counts = useMemo(() => {
    let aktif = 0;
    let ketuaTim = 0;
    let nonaktif = 0;
    for (const u of users) {
      if (u.is_active !== false) {
        aktif++;
        if (u.role === 'ketua_tim') ketuaTim++;
      } else {
        nonaktif++;
      }
    }
    return { semua: users.length, aktif, ketuaTim, nonaktif };
  }, [users]);

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => map.set(u.id, u.full_name));
    return map;
  }, [users]);

  const filteredUsers = useMemo(() => {
    let result = users;

    if (filterTab === 'aktif') {
      result = result.filter((u) => u.is_active !== false);
    } else if (filterTab === 'ketua_tim') {
      result = result.filter((u) => u.role === 'ketua_tim' && u.is_active !== false);
    } else if (filterTab === 'nonaktif') {
      result = result.filter((u) => u.is_active === false);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (u) =>
          u.full_name.toLowerCase().includes(q) ||
          (u.nip && u.nip.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          (u.jabatan && u.jabatan.toLowerCase().includes(q)) ||
          (u.golongan && u.golongan.toLowerCase().includes(q)) ||
          (u.unit_kerja && u.unit_kerja.toLowerCase().includes(q)) ||
          (u.managed_teams && u.managed_teams.toLowerCase().includes(q))
      );
    }

    return [...result].sort((a, b) => {
      const aActive = a.is_active !== false ? 1 : 0;
      const bActive = b.is_active !== false ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (a.full_name || '').localeCompare(b.full_name || '', 'id');
    });
  }, [users, search, filterTab]);

  // Tutup floating action menu saat klik di luar, Esc, scroll, atau resize + navigasi panah
  useEffect(() => {
    if (!actionMenu) return;

    const raf = requestAnimationFrame(() => {
      const firstItem = actionMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (actionMenuRef.current?.contains(target)) return;
      if (actionMenu.trigger?.contains(target)) return;
      setActionMenu(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const trigger = actionMenu.trigger;
        setActionMenu(null);
        trigger?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        const items = Array.from(actionMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
        if (items.length === 0) return;
        e.preventDefault();
        const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIdx = 0;
        if (e.key === 'ArrowDown') nextIdx = (currentIdx + 1) % items.length;
        else if (e.key === 'ArrowUp') nextIdx = (currentIdx - 1 + items.length) % items.length;
        else if (e.key === 'End') nextIdx = items.length - 1;
        items[nextIdx]?.focus();
      }
    };

    const onScrollOrResize = () => setActionMenu(null);

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [actionMenu]);

  const closeDrawer = useCallback(() => {
    setSelectedUserId(null);
    setDrawerMode('detail');
    const trigger = lastTriggerRef.current;
    if (trigger && document.contains(trigger)) {
      requestAnimationFrame(() => trigger.focus());
    }
  }, []);

  // Fokus trap & Esc untuk Slide-over Detail Drawer
  useEffect(() => {
    if (!selectedUser) return;

    const prevOverflow = document.documentElement.style.overflowY;
    document.documentElement.style.overflowY = 'hidden';

    const raf = requestAnimationFrame(() => {
      drawerPanelRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      // Biarkan dialog di atas drawer (konfirmasi / ganti ketua tim) menangani keyboard lebih dulu
      if (confirmModal.isOpen || showReplaceModal || showAddModal) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDrawer();
        return;
      }
      if (e.key === 'Tab') {
        const panel = drawerPanelRef.current;
        if (!panel) return;
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => el.tabIndex !== -1 && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null
        );
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        const inside = panel.contains(active);
        if (e.shiftKey) {
          if (!inside || active === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!inside || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflowY = prevOverflow;
    };
  }, [selectedUser, closeDrawer, confirmModal.isOpen, showReplaceModal, showAddModal]);

  const populateEditForm = (u: PegawaiRow) => {
    setEditFormData({
      id: u.id,
      full_name: u.full_name || '',
      nip: u.nip || '',
      email: u.email || '',
      unit_kerja: u.unit_kerja || '',
      role: u.role || 'anggota',
      jabatan: u.jabatan || '',
      golongan: u.golongan || '',
    });
  };

  const openDetailDrawer = (u: PegawaiRow, mode: 'detail' | 'edit' = 'detail') => {
    lastTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActionMenu(null);
    setSelectedUserId(u.id);
    setDrawerMode(mode);
    setCopiedField(null);
    if (mode === 'edit') {
      populateEditForm(u);
    }
  };

  const toggleActionMenu = (e: React.MouseEvent<HTMLButtonElement>, u: PegawaiRow) => {
    e.stopPropagation();
    if (actionMenu?.user.id === u.id) {
      setActionMenu(null);
      return;
    }
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const estimatedHeight = u.role === 'ketua_tim' && u.is_active ? 290 : 250;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    setActionMenu({
      user: u,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(12, window.innerWidth - rect.right),
      trigger: btn,
    });
  };

  const openReplaceForUser = (u?: PegawaiRow) => {
    setActionMenu(null);
    let preselectedTeam = '';
    if (u) {
      const candidateTeams = (u.managed_teams || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const matched = candidateTeams.find((t) => teams.some((row) => row.tim_kerja === t));
      preselectedTeam = matched || (u.unit_kerja && teams.some((row) => row.tim_kerja === u.unit_kerja) ? u.unit_kerja : '');
    }
    setReplaceTeam(preselectedTeam);
    setReplaceNewUserId('');
    setShowReplaceModal(true);
  };

  const handleCopyDetail = async (field: 'nip' | 'email', value: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopiedField(field);
      toast.success(field === 'nip' ? 'NIP disalin.' : 'Email disalin.');
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await createEmployee(formData);
      if (res.success) {
        toast.success('Pegawai berhasil ditambahkan.');
        setShowAddModal(false);
        setFormData({
          email: '',
          password: '',
          full_name: '',
          nip: '',
          unit_kerja: '',
          role: 'anggota',
          jabatan: '',
          golongan: '',
        });
        refetch();
      } else {
        toast.error('Gagal menambahkan pegawai: ' + res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsEditing(true);
    try {
      const res = await updateEmployeeProfile({
        id: editFormData.id,
        full_name: editFormData.full_name,
        nip: editFormData.nip,
        unit_kerja: editFormData.unit_kerja,
        role: editFormData.role,
        jabatan: editFormData.jabatan,
        golongan: editFormData.golongan,
      });

      if (res.success) {
        toast.success('Profil pegawai diperbarui.');
        setDrawerMode('detail');
        await refetch();
      } else {
        toast.error('Gagal memperbarui profil: ' + res.error);
      }
    } catch (err: unknown) {
      toast.error('Terjadi kesalahan: ' + (err instanceof Error ? err.message : 'Coba lagi.'));
    } finally {
      setIsEditing(false);
    }
  };

  const handleDelete = (u: PegawaiRow) => {
    setActionMenu(null);
    setConfirmModal({
      isOpen: true,
      title: `Hapus akun ${u.full_name}?`,
      message:
        'Akun beserta seluruh data dan riwayat CKP pegawai ini akan dihapus secara permanen dan tidak bisa dikembalikan.',
      confirmText: 'Hapus pegawai',
      confirmVariant: 'destructive',
      onConfirm: async () => {
        const res = await deleteEmployee(u.id);
        if (res.success) {
          toast.success(`Akun ${u.full_name} berhasil dihapus.`);
          if (selectedUserId === u.id) setSelectedUserId(null);
          await refetch();
        } else {
          toast.error('Gagal menghapus pegawai: ' + res.error);
        }
      },
    });
  };

  const handleResetPassword = (u: PegawaiRow) => {
    setActionMenu(null);
    setConfirmModal({
      isOpen: true,
      title: 'Reset kata sandi?',
      message: `Kata sandi ${u.full_name} akan diatur ulang menjadi “Password123!”.`,
      confirmText: 'Reset kata sandi',
      confirmVariant: 'warning',
      onConfirm: async () => {
        const res = await resetPassword(u.id);
        if (res.success) {
          toast.success(`Kata sandi ${u.full_name} diatur menjadi Password123!`, {
            action: {
              label: 'Salin sandi',
              onClick: () => {
                void copyText('Password123!').then((ok) => {
                  if (ok) toast.success('Kata sandi disalin.');
                });
              },
            },
          });
        } else {
          toast.error('Gagal mereset kata sandi: ' + res.error);
        }
      },
    });
  };

  const handleToggleStatus = (u: PegawaiRow) => {
    setActionMenu(null);
    const currentStatus = u.is_active !== false;
    setConfirmModal({
      isOpen: true,
      title: currentStatus ? `Nonaktifkan ${u.full_name}?` : `Aktifkan ${u.full_name}?`,
      message: currentStatus
        ? 'Pegawai tidak akan bisa masuk ke SIKAP, tetapi seluruh riwayat CKP tetap tersimpan.'
        : 'Pegawai dapat kembali masuk ke SIKAP menggunakan akunnya.',
      confirmText: currentStatus ? 'Nonaktifkan akun' : 'Aktifkan akun',
      confirmVariant: currentStatus ? 'warning' : 'default',
      onConfirm: async () => {
        queryClient.setQueryData(['admin-pegawai'], (old: PegawaiRow[] | undefined) => {
          if (!old) return old;
          return old.map((row) => (row.id === u.id ? { ...row, is_active: !currentStatus } : row));
        });

        const res = await toggleEmployeeStatus(u.id, currentStatus);
        if (res.success) {
          toast.success(`Akun ${u.full_name} berhasil di${currentStatus ? 'nonaktifkan' : 'aktifkan'}.`);
          await refetch();
        } else {
          queryClient.setQueryData(['admin-pegawai'], (old: PegawaiRow[] | undefined) => {
            if (!old) return old;
            return old.map((row) => (row.id === u.id ? { ...row, is_active: currentStatus } : row));
          });
          toast.error('Gagal mengubah status akun: ' + res.error);
        }
      },
    });
  };

  const runConfirmedAction = async () => {
    setIsConfirming(true);
    try {
      await confirmModal.onConfirm();
      setConfirmModal((prev) => ({ ...prev, isOpen: false }));
    } finally {
      setIsConfirming(false);
    }
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTeam) return toast.error('Pilih tim terlebih dahulu.');
    if (!replaceNewUserId) return toast.error('Pilih pegawai pengganti.');

    setIsReplacing(true);
    try {
      const res = await replaceKetuaTimByTeam(replaceTeam, replaceNewUserId);
      if (res.success) {
        toast.success('Ketua tim berhasil diganti.');
        setShowReplaceModal(false);
        setReplaceTeam('');
        setReplaceNewUserId('');
        refetch();
        refetchTeams();
      } else {
        toast.error('Gagal mengganti ketua tim: ' + res.error);
      }
    } finally {
      setIsReplacing(false);
    }
  };

  const managedTeamsList = selectedUser?.managed_teams
    ? selectedUser.managed_teams
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <>
      <Header />
      <div className="page-enter mx-auto w-full max-w-[1120px] space-y-5 px-5 py-6 sm:px-6 lg:px-8">
        {/* ── Toolbar ringkas: pencarian, filter, dan aksi utama ── */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="search-input w-full sm:w-64">
              <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--redup)' }} aria-hidden="true" />
              <input
                type="search"
                placeholder="Cari nama, NIP, jabatan…"
                aria-label="Cari pegawai"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="rounded p-0.5 transition-colors hover:bg-[var(--kontrol)]"
                  style={{ color: 'var(--redup)' }}
                  aria-label="Hapus pencarian"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="view-toggle self-start overflow-x-auto max-w-full" role="tablist" aria-label="Filter daftar pegawai">
              {(
                [
                  { id: 'semua', label: 'Semua', count: counts.semua },
                  { id: 'aktif', label: 'Aktif', count: counts.aktif },
                  { id: 'ketua_tim', label: 'Ketua Tim', count: counts.ketuaTim },
                  { id: 'nonaktif', label: 'Non-aktif', count: counts.nonaktif },
                ] as const
              ).map((tab) => {
                const active = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilterTab(tab.id)}
                    className={`view-toggle-btn whitespace-nowrap ${active ? 'active' : ''}`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className="angka-tabular text-[11.5px]"
                      style={{ color: active ? 'var(--sekunder)' : 'var(--redup)' }}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openReplaceForUser()}
              className="btn-secondary flex-1 sm:flex-none"
            >
              <ArrowRightLeft size={15} aria-hidden="true" />
              <span>Ganti ketua tim</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="btn-primary flex-1 sm:flex-none"
            >
              <Plus size={15} aria-hidden="true" />
              <span>Tambah pegawai</span>
            </button>
          </div>
        </div>

        {/* ── Daftar Pegawai Minimalis ── */}
        {isPending ? (
          <div className="permukaan flex flex-col items-center justify-center py-20">
            <RefreshCw className="mb-3 h-5 w-5 animate-spin" style={{ color: 'var(--aksen-tinta)' }} />
            <p className="text-[13px]" style={{ color: 'var(--sekunder)' }}>
              Memuat data pegawai…
            </p>
          </div>
        ) : (
          <div className="permukaan overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13.5px] angka-tabular">
                <thead
                  style={{
                    background: 'var(--permukaan-halus)',
                    color: 'var(--sekunder)',
                    borderBottom: '1px solid var(--garis)',
                  }}
                >
                  <tr>
                    <th className="px-5 py-3 font-medium">Pegawai</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Peran</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap text-center">Status</th>
                    <th className="px-5 py-3 font-medium whitespace-nowrap text-right w-[104px]">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isActive = u.is_active !== false;
                    const isSelected = selectedUserId === u.id;
                    const hint = getSearchHint(u, search);
                    const roleLabel = ROLE_LABELS[u.role] || u.role;

                    return (
                      <tr
                        key={u.id}
                        onClick={() => openDetailDrawer(u, 'detail')}
                        className="group table-row cursor-pointer border-b last:border-b-0"
                        style={{
                          borderColor: 'var(--garis)',
                          background: isSelected ? 'var(--permukaan-halus)' : undefined,
                          opacity: isActive ? 1 : 0.62,
                        }}
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="grid size-8 shrink-0 place-items-center rounded-full text-[11.5px] font-semibold"
                              style={getAvatarStyle(u.role, isActive)}
                              aria-hidden="true"
                            >
                              {getInitials(u.full_name)}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDetailDrawer(u, 'detail');
                                }}
                                className="block max-w-full truncate text-left text-[14px] font-medium leading-snug rounded focus-visible:outline-2 focus-visible:outline-[var(--aksen-cerah)]"
                                style={{ color: 'var(--tinta)' }}
                              >
                                {u.full_name}
                              </button>
                              {hint && (
                                <p className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--redup)' }}>
                                  {hint}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium"
                            style={getRolePillStyle(u.role)}
                          >
                            {roleLabel}
                          </span>
                        </td>

                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span className={`badge-pill ${isActive ? 'badge-approved' : 'badge-none'}`}>
                            {isActive ? 'Aktif' : 'Non-aktif'}
                          </span>
                        </td>

                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={(e) => toggleActionMenu(e, u)}
                              className="tombol-ikon"
                              aria-label={`Tindakan untuk ${u.full_name}`}
                              aria-haspopup="menu"
                              aria-expanded={actionMenu?.user.id === u.id}
                              title="Tindakan"
                            >
                              <MoreHorizontal size={16} />
                            </button>
                            <span
                              className="grid size-6 place-items-center transition-colors"
                              style={{ color: 'var(--redup)' }}
                              aria-hidden="true"
                            >
                              <ChevronRight size={15} className="opacity-55 group-hover:opacity-100" />
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-16 text-center">
                        <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>
                          Tidak ada pegawai ditemukan
                        </p>
                        <p className="mt-1 text-[13px]" style={{ color: 'var(--redup)' }}>
                          Coba ubah kata kunci pencarian atau pilih tab filter lain.
                        </p>
                        {(search || filterTab !== 'semua') && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-4"
                            onClick={() => {
                              setSearch('');
                              setFilterTab('semua');
                            }}
                          >
                            Tampilkan semua pegawai
                          </Button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredUsers.length > 0 && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-2.5 text-[12px]"
                style={{
                  borderColor: 'var(--garis)',
                  background: 'var(--permukaan-halus)',
                  color: 'var(--redup)',
                }}
              >
                <span className="angka-tabular">
                  Menampilkan {filteredUsers.length} dari {users.length} pegawai
                </span>
                <span>Klik nama pegawai untuk melihat detail lengkap</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Floating Action Menu (Portal agar selalu bersih & tidak terpotong) ── */}
      {actionMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={actionMenuRef}
            role="menu"
            aria-label={`Tindakan untuk ${actionMenu.user.full_name}`}
            className="fixed z-[350] w-[224px] rounded-[12px] p-1.5 sikap-pop-in"
            style={{
              top: actionMenu.top,
              bottom: actionMenu.bottom,
              right: actionMenu.right,
              transformOrigin: actionMenu.bottom !== undefined ? 'bottom right' : 'top right',
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              boxShadow: 'var(--bayang-modal)',
            }}
          >
            <div className="px-2.5 py-1.5">
              <p className="truncate text-[12px] font-medium" style={{ color: 'var(--redup)' }}>
                {actionMenu.user.full_name}
              </p>
            </div>

            <div className="my-1 border-t" style={{ borderColor: 'var(--garis)' }} />

            <button
              type="button"
              role="menuitem"
              onClick={() => openDetailDrawer(actionMenu.user, 'detail')}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--permukaan-halus)] focus-visible:outline-offset-[-2px]"
              style={{ color: 'var(--tinta)' }}
            >
              <Eye size={15} style={{ color: 'var(--sekunder)' }} aria-hidden="true" />
              <span>Lihat detail</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openDetailDrawer(actionMenu.user, 'edit')}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--permukaan-halus)] focus-visible:outline-offset-[-2px]"
              style={{ color: 'var(--tinta)' }}
            >
              <Pencil size={15} style={{ color: 'var(--sekunder)' }} aria-hidden="true" />
              <span>Edit profil &amp; jabatan</span>
            </button>

            {actionMenu.user.role === 'ketua_tim' && actionMenu.user.is_active !== false && (
              <button
                type="button"
                role="menuitem"
                onClick={() => openReplaceForUser(actionMenu.user)}
                className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--permukaan-halus)] focus-visible:outline-offset-[-2px]"
                style={{ color: 'var(--tinta)' }}
              >
                <ArrowRightLeft size={15} style={{ color: 'var(--sekunder)' }} aria-hidden="true" />
                <span>Ganti ketua tim</span>
              </button>
            )}

            <div className="my-1 border-t" style={{ borderColor: 'var(--garis)' }} />

            <button
              type="button"
              role="menuitem"
              onClick={() => handleResetPassword(actionMenu.user)}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--permukaan-halus)] focus-visible:outline-offset-[-2px]"
              style={{ color: 'var(--tinta)' }}
            >
              <KeyRound size={15} style={{ color: 'var(--sekunder)' }} aria-hidden="true" />
              <span>Reset kata sandi</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleToggleStatus(actionMenu.user)}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--permukaan-halus)] focus-visible:outline-offset-[-2px]"
              style={{
                color: actionMenu.user.is_active !== false ? 'var(--peringatan-tinta)' : 'var(--ok-tinta)',
              }}
            >
              {actionMenu.user.is_active !== false ? (
                <UserX size={15} aria-hidden="true" />
              ) : (
                <UserCheck size={15} aria-hidden="true" />
              )}
              <span>{actionMenu.user.is_active !== false ? 'Nonaktifkan akun' : 'Aktifkan akun'}</span>
            </button>

            <div className="my-1 border-t" style={{ borderColor: 'var(--garis)' }} />

            <button
              type="button"
              role="menuitem"
              onClick={() => handleDelete(actionMenu.user)}
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:bg-[var(--bahaya-lembut)] focus-visible:outline-offset-[-2px]"
              style={{ color: 'var(--bahaya-tinta)' }}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Hapus permanen</span>
            </button>
          </div>,
          document.body
        )}

      {/* ── Slide-over Drawer: Detail & Edit Pegawai ── */}
      {selectedUser &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[380] flex justify-end">
            <div
              className="fixed inset-0 sikap-fade-in"
              style={{ background: 'var(--scrim)' }}
              onClick={closeDrawer}
              aria-hidden="true"
            />

            <aside
              ref={drawerPanelRef}
              role="dialog"
              aria-modal="true"
              aria-label={drawerMode === 'edit' ? `Edit profil ${selectedUser.full_name}` : `Detail ${selectedUser.full_name}`}
              tabIndex={-1}
              className="relative z-10 flex h-full w-full max-w-[460px] flex-col focus:outline-none sikap-fade-in"
              style={{
                background: 'var(--permukaan)',
                borderLeft: '1px solid var(--garis-kuat)',
                boxShadow: 'var(--bayang-modal)',
              }}
            >
              {drawerMode === 'detail' ? (
                <>
                  {/* Header Detail */}
                  <div
                    className="flex items-start justify-between gap-3 px-6 py-5 border-b"
                    style={{ borderColor: 'var(--garis)' }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="grid size-12 shrink-0 place-items-center rounded-full text-[15px] font-semibold"
                        style={getAvatarStyle(selectedUser.role, selectedUser.is_active !== false)}
                        aria-hidden="true"
                      >
                        {getInitials(selectedUser.full_name)}
                      </span>
                      <div className="min-w-0">
                        <h2
                          className="text-[17px] font-semibold leading-snug truncate"
                          style={{ color: 'var(--tinta)' }}
                          title={selectedUser.full_name}
                        >
                          {selectedUser.full_name}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                            style={getRolePillStyle(selectedUser.role)}
                          >
                            {ROLE_LABELS[selectedUser.role] || selectedUser.role}
                          </span>
                          <span
                            className={`badge-pill !text-[11.5px] !py-0.5 ${
                              selectedUser.is_active !== false ? 'badge-approved' : 'badge-none'
                            }`}
                          >
                            {selectedUser.is_active !== false ? 'Aktif' : 'Non-aktif'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="tombol-ikon"
                      aria-label="Tutup detail pegawai"
                    >
                      <X size={17} />
                    </button>
                  </div>

                  {/* Isi Detail */}
                  <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                    {/* Aksi cepat utama */}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="default"
                        size="default"
                        className="flex-1"
                        onClick={() => {
                          populateEditForm(selectedUser);
                          setDrawerMode('edit');
                        }}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>Edit profil</span>
                      </Button>
                      {selectedUser.role === 'ketua_tim' && selectedUser.is_active !== false && (
                        <Button
                          type="button"
                          variant="outline"
                          size="default"
                          onClick={() => openReplaceForUser(selectedUser)}
                        >
                          <ArrowRightLeft size={15} aria-hidden="true" />
                          <span>Ganti ketua tim</span>
                        </Button>
                      )}
                    </div>

                    {/* Informasi kepegawaian */}
                    <div className="space-y-2">
                      <h3 className="text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
                        Informasi kepegawaian
                      </h3>

                      <dl
                        className="divide-y rounded-[14px] px-4"
                        style={{ background: 'var(--permukaan-halus)', borderColor: 'var(--garis)' }}
                      >
                        <div className="flex items-center justify-between gap-3 py-3" style={{ borderColor: 'var(--garis)' }}>
                          <div className="min-w-0">
                            <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                              NIP
                            </dt>
                            <dd className="mono mt-0.5 text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              {selectedUser.nip || '—'}
                            </dd>
                          </div>
                          {selectedUser.nip && (
                            <button
                              type="button"
                              onClick={() => handleCopyDetail('nip', selectedUser.nip!)}
                              className="tombol-ikon"
                              title="Salin NIP"
                              aria-label="Salin NIP"
                            >
                              {copiedField === 'nip' ? (
                                <Check size={14} style={{ color: 'var(--ok-tinta)' }} />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3 py-3" style={{ borderColor: 'var(--garis)' }}>
                          <div className="min-w-0">
                            <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                              Email
                            </dt>
                            <dd className="mt-0.5 truncate text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              {selectedUser.email}
                            </dd>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyDetail('email', selectedUser.email)}
                            className="tombol-ikon"
                            title="Salin email"
                            aria-label="Salin email"
                          >
                            {copiedField === 'email' ? (
                              <Check size={14} style={{ color: 'var(--ok-tinta)' }} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>

                        <div className="py-3" style={{ borderColor: 'var(--garis)' }}>
                          <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                            Jabatan
                          </dt>
                          <dd className="mt-0.5 text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                            {selectedUser.jabatan || '—'}
                          </dd>
                        </div>

                        <div className="grid grid-cols-2 gap-4 py-3" style={{ borderColor: 'var(--garis)' }}>
                          <div>
                            <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                              Pangkat / Golongan
                            </dt>
                            <dd className="mt-0.5 text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              {selectedUser.golongan || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                              Unit Kerja
                            </dt>
                            <dd className="mt-0.5 text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              {selectedUser.unit_kerja || '—'}
                            </dd>
                          </div>
                        </div>

                        {managedTeamsList.length > 0 && (
                          <div className="py-3" style={{ borderColor: 'var(--garis)' }}>
                            <dt className="text-[12px]" style={{ color: 'var(--redup)' }}>
                              Tim yang dipimpin
                            </dt>
                            <dd className="mt-2 flex flex-wrap gap-1.5">
                              {managedTeamsList.map((tim) => (
                                <span
                                  key={tim}
                                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-medium"
                                  style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
                                >
                                  {tim}
                                </span>
                              ))}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    {/* Pengelolaan akun */}
                    <div className="space-y-2">
                      <h3 className="text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
                        Pengelolaan akun
                      </h3>

                      <div
                        className="divide-y rounded-[14px] px-4"
                        style={{ background: 'var(--permukaan-halus)', borderColor: 'var(--garis)' }}
                      >
                        <div className="flex items-center justify-between gap-3 py-3.5" style={{ borderColor: 'var(--garis)' }}>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              Reset kata sandi
                            </p>
                            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--sekunder)' }}>
                              Atur ulang menjadi Password123!
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleResetPassword(selectedUser)}
                          >
                            <KeyRound size={13} aria-hidden="true" />
                            <span>Reset</span>
                          </Button>
                        </div>

                        <div className="flex items-center justify-between gap-3 py-3.5" style={{ borderColor: 'var(--garis)' }}>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
                              {selectedUser.is_active !== false ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                            </p>
                            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--sekunder)' }}>
                              {selectedUser.is_active !== false
                                ? 'Cegah login tanpa menghapus data CKP'
                                : 'Izinkan pegawai masuk kembali ke SIKAP'}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleStatus(selectedUser)}
                            style={
                              selectedUser.is_active !== false
                                ? { color: 'var(--peringatan-tinta)' }
                                : { color: 'var(--ok-tinta)' }
                            }
                          >
                            {selectedUser.is_active !== false ? (
                              <>
                                <UserX size={13} aria-hidden="true" />
                                <span>Nonaktifkan</span>
                              </>
                            ) : (
                              <>
                                <UserCheck size={13} aria-hidden="true" />
                                <span>Aktifkan</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Zona bahaya */}
                    <div
                      className="flex items-center justify-between gap-3 rounded-[14px] px-4 py-3.5"
                      style={{ background: 'var(--bahaya-lembut)' }}
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium" style={{ color: 'var(--bahaya-tinta)' }}>
                          Hapus akun permanen
                        </p>
                        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--bahaya-tinta)', opacity: 0.85 }}>
                          Menghapus akun beserta seluruh riwayat CKP
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDelete(selectedUser)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>Hapus</span>
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                /* ── Mode Edit Inline di dalam Drawer ── */
                <form onSubmit={handleEditEmployee} className="flex h-full flex-col">
                  <div
                    className="flex items-center justify-between gap-3 px-6 py-4 border-b"
                    style={{ borderColor: 'var(--garis)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setDrawerMode('detail')}
                        className="tombol-ikon"
                        aria-label="Kembali ke detail pegawai"
                      >
                        <ArrowLeft size={16} />
                      </button>
                      <div className="min-w-0">
                        <h2 className="text-[16px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>
                          Edit profil pegawai
                        </h2>
                        <p className="truncate text-[12px]" style={{ color: 'var(--redup)' }}>
                          {editFormData.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="tombol-ikon"
                      aria-label="Tutup panel"
                    >
                      <X size={17} />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-[13.5px]">
                    <div>
                      <label htmlFor="edit-full-name" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                        Nama lengkap
                      </label>
                      <input
                        id="edit-full-name"
                        required
                        type="text"
                        value={editFormData.full_name}
                        onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
                        className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="edit-nip" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                          NIP
                        </label>
                        <input
                          id="edit-nip"
                          type="text"
                          value={editFormData.nip}
                          onChange={(e) => setEditFormData({ ...editFormData, nip: e.target.value })}
                          className="neu-field mono h-10 w-full px-3.5 text-[13px]"
                        />
                      </div>
                      <div>
                        <label htmlFor="edit-role" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                          Peran
                        </label>
                        <select
                          id="edit-role"
                          value={editFormData.role}
                          onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value })}
                          className="neu-field h-10 w-full px-3 text-[13.5px]"
                        >
                          <option value="anggota">Pegawai</option>
                          <option value="ketua_tim">Ketua Tim</option>
                          <option value="pimpinan">Pimpinan</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="edit-jabatan" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                        Jabatan
                      </label>
                      <input
                        id="edit-jabatan"
                        list="jabatan-list"
                        type="text"
                        placeholder="Contoh: Statistisi Ahli Muda"
                        value={editFormData.jabatan}
                        onChange={(e) => setEditFormData({ ...editFormData, jabatan: e.target.value })}
                        className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="edit-golongan" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                          Pangkat / Golongan
                        </label>
                        <input
                          id="edit-golongan"
                          list="golongan-list"
                          type="text"
                          placeholder="Contoh: Penata Tk.I, III/d"
                          value={editFormData.golongan}
                          onChange={(e) => setEditFormData({ ...editFormData, golongan: e.target.value })}
                          className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                        />
                      </div>
                      <div>
                        <label htmlFor="edit-unit" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                          Unit kerja
                        </label>
                        <input
                          id="edit-unit"
                          type="text"
                          value={editFormData.unit_kerja}
                          onChange={(e) => setEditFormData({ ...editFormData, unit_kerja: e.target.value })}
                          className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="edit-email" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
                        Email (tidak dapat diubah)
                      </label>
                      <input
                        id="edit-email"
                        type="email"
                        disabled
                        value={editFormData.email}
                        className="h-10 w-full cursor-not-allowed rounded-[10px] px-3.5 text-[13.5px] opacity-65"
                        style={{
                          background: 'var(--permukaan-halus)',
                          border: '1px solid var(--garis)',
                          color: 'var(--sekunder)',
                        }}
                      />
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-end gap-2 border-t px-6 py-4"
                    style={{ borderColor: 'var(--garis)' }}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDrawerMode('detail')}
                      disabled={isEditing}
                    >
                      Batal
                    </Button>
                    <Button type="submit" loading={isEditing} className="min-w-[144px]">
                      {isEditing ? 'Menyimpan…' : 'Simpan perubahan'}
                    </Button>
                  </div>
                </form>
              )}
            </aside>
          </div>,
          document.body
        )}

      {/* ── Dialog Tambah Pegawai ── */}
      <Dialog
        open={showAddModal}
        onClose={() => {
          if (!isSubmitting) setShowAddModal(false);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah pegawai baru</DialogTitle>
            <DialogDescription>Buat akun baru untuk pegawai agar dapat mengakses SIKAP.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddEmployee}>
            <DialogBody className="space-y-4 text-[13.5px]">
              <div>
                <label htmlFor="add-full-name" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                  Nama lengkap
                </label>
                <input
                  id="add-full-name"
                  required
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="add-nip" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    NIP
                  </label>
                  <input
                    id="add-nip"
                    required
                    type="text"
                    value={formData.nip}
                    onChange={(e) => setFormData({ ...formData, nip: e.target.value })}
                    className="neu-field mono h-10 w-full px-3.5 text-[13px]"
                  />
                </div>
                <div>
                  <label htmlFor="add-role" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    Peran
                  </label>
                  <select
                    id="add-role"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="neu-field h-10 w-full px-3 text-[13.5px]"
                  >
                    <option value="anggota">Pegawai</option>
                    <option value="ketua_tim">Ketua Tim</option>
                    <option value="pimpinan">Pimpinan</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="add-email" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    Email
                  </label>
                  <input
                    id="add-email"
                    required
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                  />
                </div>
                <div>
                  <label htmlFor="add-password" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    Kata sandi awal
                  </label>
                  <input
                    id="add-password"
                    required
                    type="text"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="add-jabatan" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    Jabatan
                  </label>
                  <input
                    id="add-jabatan"
                    list="jabatan-list"
                    type="text"
                    placeholder="Contoh: Statistisi Ahli Muda"
                    value={formData.jabatan}
                    onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })}
                    className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                  />
                </div>
                <div>
                  <label htmlFor="add-golongan" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                    Pangkat / Golongan
                  </label>
                  <input
                    id="add-golongan"
                    list="golongan-list"
                    type="text"
                    placeholder="Contoh: Penata Tk.I, III/d"
                    value={formData.golongan}
                    onChange={(e) => setFormData({ ...formData, golongan: e.target.value })}
                    className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="add-unit" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                  Unit kerja
                </label>
                <input
                  id="add-unit"
                  type="text"
                  value={formData.unit_kerja}
                  onChange={(e) => setFormData({ ...formData, unit_kerja: e.target.value })}
                  className="neu-field h-10 w-full px-3.5 text-[13.5px]"
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAddModal(false)}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button type="submit" loading={isSubmitting} className="min-w-[136px]">
                {isSubmitting ? 'Menyimpan…' : 'Simpan pegawai'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Dialog Ganti Ketua Tim ── */}
      <Dialog
        open={showReplaceModal}
        onClose={() => {
          if (!isReplacing) setShowReplaceModal(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ganti ketua tim</DialogTitle>
            <DialogDescription>
              Pilih tim lalu pilih pegawai penggantinya. Seluruh Rencana Kinerja aktif tim ini akan dipindahkan ke pengganti.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReplaceSubmit}>
            <DialogBody className="space-y-4 text-[13.5px]">
              <div>
                <label htmlFor="replace-team" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                  Pilih tim
                </label>
                <select
                  id="replace-team"
                  value={replaceTeam}
                  onChange={(e) => setReplaceTeam(e.target.value)}
                  required
                  className="neu-field h-10 w-full px-3 text-[13.5px]"
                >
                  <option value="">Pilih tim kerja…</option>
                  {teams.map((t) => (
                    <option key={t.tim_kerja} value={t.tim_kerja}>
                      {t.tim_kerja}
                      {t.ketua_tim_id ? ` — saat ini: ${userNameById.get(t.ketua_tim_id) || '?'}` : ' — belum ada ketua'}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="replace-user" className="mb-1.5 block text-[12.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
                  Pegawai pengganti
                </label>
                <select
                  id="replace-user"
                  value={replaceNewUserId}
                  onChange={(e) => setReplaceNewUserId(e.target.value)}
                  required
                  className="neu-field h-10 w-full px-3 text-[13.5px]"
                >
                  <option value="">Pilih pegawai aktif…</option>
                  {users
                    .filter(
                      (u) =>
                        u.is_active !== false &&
                        u.id !== (teams.find((t) => t.tim_kerja === replaceTeam)?.ketua_tim_id ?? '')
                    )
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                        {u.role !== 'anggota' ? ` (${ROLE_LABELS[u.role] || u.role})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowReplaceModal(false)}
                disabled={isReplacing}
              >
                Batal
              </Button>
              <Button type="submit" loading={isReplacing} className="min-w-[144px]">
                {isReplacing ? 'Menyimpan…' : 'Simpan perubahan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Dialog Konfirmasi Tindakan ── */}
      <Dialog
        open={confirmModal.isOpen}
        onClose={() => {
          if (!isConfirming) setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{confirmModal.title}</DialogTitle>
            <DialogDescription>{confirmModal.message}</DialogDescription>
          </DialogHeader>
          <DialogBody className="py-1" />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
              disabled={isConfirming}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={confirmModal.confirmVariant}
              onClick={runConfirmedAction}
              loading={isConfirming}
            >
              {isConfirming ? 'Memproses…' : confirmModal.confirmText}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Referensi datalist jabatan & golongan */}
      <datalist id="jabatan-list">
        <option value="Kepala BPS Kabupaten Belitung" />
        <option value="Kepala Subbagian Umum" />
        <option value="Statistisi Ahli Madya" />
        <option value="Statistisi Ahli Muda" />
        <option value="Statistisi Ahli Pertama" />
        <option value="Statistisi Penyelia" />
        <option value="Statistisi Mahir" />
        <option value="Statistisi Terampil" />
        <option value="Pranata Komputer Ahli Pertama" />
        <option value="Pranata Komputer Mahir" />
        <option value="Pranata SDM Aparatur Terampil" />
        <option value="Analis Pengelolaan Keuangan APBN Ahli Muda" />
        <option value="Operator Layanan Operasional" />
        <option value="Pengelola Umum Operasional" />
        <option value="Pelaksana" />
      </datalist>

      <datalist id="golongan-list">
        <option value="Pembina Tk.I, IV/b" />
        <option value="Pembina, IV/a" />
        <option value="Penata Tk.I, III/d" />
        <option value="Penata, III/c" />
        <option value="Penata Muda Tk.I, III/b" />
        <option value="Penata Muda, III/a" />
        <option value="Pengatur Tk.I, II/d" />
        <option value="Pengatur, II/c" />
        <option value="Pengatur Muda Tk.I, II/b" />
        <option value="Pengatur Muda, II/a" />
        <option value="VII" />
        <option value="V" />
        <option value="III" />
      </datalist>
    </>
  );
}
