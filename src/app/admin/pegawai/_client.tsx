"use client";

import React, { useState, useMemo } from 'react';
import { runSafeRead } from '@/lib/supabase/read';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { Header } from '@/components/layout/header';
import type { User } from '@/types/database';
import { Search, Plus, Trash2, Key, RefreshCw, ShieldCheck, Briefcase, Mail, XCircle, CheckCircle, ArrowRightLeft, Pencil } from 'lucide-react';
import { createEmployee, deleteEmployee, resetPassword, toggleEmployeeStatus, replaceKetuaTimByTeam, updateEmployeeProfile } from '@/app/actions/admin';
import { toast } from 'sonner';

export default function AdminPegawaiClient({ initialUsers }: { initialUsers: User[] }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  
  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Ganti Ketua Tim (berbasis TIM) state
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [replaceTeam, setReplaceTeam] = useState('');
  const [replaceNewUserId, setReplaceNewUserId] = useState('');

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    confirmStyle: 'danger' | 'warning' | 'primary';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya',
    confirmStyle: 'primary',
    onConfirm: () => {},
  });
  const [isReplacing, setIsReplacing] = useState(false);

  // Edit Pegawai Modal State
  const [showEditModal, setShowEditModal] = useState(false);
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

  const { data: usersData, isPending, refetch } = useQuery({
    queryKey: ['admin-pegawai'],
    queryFn: () =>
      runSafeRead(async (supabase) => {
        const [{ data, error }, { data: profiles }, { data: mappings }] = await Promise.all([
          supabase.from('users').select('*').order('full_name'),
          supabase.from('employee_profiles').select('user_id, jabatan, golongan'),
          supabase.from('rk_ketua_tim_mapping').select('ketua_tim_id, tim_kerja').eq('is_active', true).not('ketua_tim_id', 'is', null),
        ]);

        if (error) throw error;
        
        const users = (data as (User & { managed_teams?: string })[]) ?? [];
        const profileMap = new Map<string, { jabatan: string | null; golongan: string | null }>();
        (profiles || []).forEach((p: any) => {
          profileMap.set(p.user_id, p);
        });

        users.forEach(u => {
          const p = profileMap.get(u.id);
          if (p) {
            u.jabatan = p.jabatan;
            u.golongan = p.golongan;
          }
          if (mappings && u.role === 'ketua_tim') {
            const tims = mappings.filter((m: any) => m.ketua_tim_id === u.id).map((m: any) => m.tim_kerja).filter(Boolean);
            if (tims.length > 0) {
              u.managed_teams = [...new Set(tims)].join(', ');
            }
          }
        });

        // Urutkan: Pegawai aktif di atas, pegawai nonaktif di paling bawah
        users.sort((a, b) => {
          const aActive = a.is_active !== false ? 1 : 0;
          const bActive = b.is_active !== false ? 1 : 0;
          if (aActive !== bActive) {
            return bActive - aActive;
          }
          return (a.full_name || '').localeCompare(b.full_name || '', 'id');
        });

        return users;
      }),
    initialData: initialUsers as (User & { managed_teams?: string })[],
    retry: false,
  });

  // Daftar tim aktif + ketua saat ini (sumber: rk_ketua_tim_mapping).
  // Dipakai untuk pemilih "Ganti Ketua Tim" berbasis tim.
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

  const users = usersData || [];
  const teams = teamsData || [];
  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    (usersData || []).forEach((u) => map.set(u.id, u.full_name));
    return map;
  }, [usersData]);
  const filteredUsers = useMemo(() => {
    let result = users;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = users.filter(u => 
        u.full_name.toLowerCase().includes(q) ||
        (u.nip && u.nip.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.jabatan && u.jabatan.toLowerCase().includes(q)) ||
        (u.golongan && u.golongan.toLowerCase().includes(q))
      );
    }

    // Pastikan urutan selalu: aktif di atas, nonaktif di paling bawah
    return [...result].sort((a, b) => {
      const aActive = a.is_active !== false ? 1 : 0;
      const bActive = b.is_active !== false ? 1 : 0;
      if (aActive !== bActive) {
        return bActive - aActive;
      }
      return (a.full_name || '').localeCompare(b.full_name || '', 'id');
    });
  }, [users, search]);

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await createEmployee(formData);
      if (res.success) {
        toast.success("Pegawai berhasil ditambahkan");
        setShowAddModal(false);
        setFormData({ email: '', password: '', full_name: '', nip: '', unit_kerja: '', role: 'anggota', jabatan: '', golongan: '' });
        refetch();
      } else {
        toast.error("Gagal menambahkan pegawai: " + res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (u: User) => {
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
    setShowEditModal(true);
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
        toast.success("Profil dan jabatan pegawai berhasil diperbarui!");
        setShowEditModal(false);
        refetch();
      } else {
        toast.error("Gagal memperbarui profil: " + res.error);
      }
    } catch (err: any) {
      toast.error("Terjadi kesalahan: " + err.message);
    } finally {
      setIsEditing(false);
    }
  };

  const handleDelete = (userId: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Konfirmasi Hapus',
      message: `Yakin ingin menghapus secara permanen akun ${name}? Semua data CKP-nya juga akan ikut terhapus dan tidak dapat dikembalikan.`,
      confirmText: 'Hapus Pegawai',
      confirmStyle: 'danger',
      onConfirm: async () => {
        const res = await deleteEmployee(userId);
        if (res.success) {
          toast.success("Pegawai berhasil dihapus");
          refetch();
        } else {
          toast.error("Gagal menghapus: " + res.error);
        }
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleResetPassword = (userId: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Reset Password',
      message: `Yakin ingin me-reset kata sandi ${name} menjadi "Password123!"?`,
      confirmText: 'Reset Password',
      confirmStyle: 'warning',
      onConfirm: async () => {
        const res = await resetPassword(userId);
        if (res.success) {
          toast.success(res.message);
        } else {
          toast.error("Gagal reset password: " + res.error);
        }
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleToggleStatus = (userId: string, currentStatus: boolean, name: string) => {
    const actionName = currentStatus ? 'Menonaktifkan' : 'Mengaktifkan';
    setConfirmModal({
      isOpen: true,
      title: `${actionName} Akun`,
      message: `Yakin ingin ${currentStatus ? 'me-nonaktifkan' : 'mengaktifkan'} ${name}?`,
      confirmText: currentStatus ? 'Nonaktifkan' : 'Aktifkan',
      confirmStyle: currentStatus ? 'warning' : 'primary',
      onConfirm: async () => {
        // Optimistic update agar UI langsung berubah
        queryClient.setQueryData(['admin-pegawai'], (old: any) => {
          if (!old) return old;
          return old.map((u: any) => u.id === userId ? { ...u, is_active: !currentStatus } : u);
        });

        const res = await toggleEmployeeStatus(userId, currentStatus);
        if (res.success) {
          toast.success(`Pegawai berhasil di${currentStatus ? 'nonaktifkan' : 'aktifkan'}`);
          refetch();
        } else {
          // Revert jika gagal
          queryClient.setQueryData(['admin-pegawai'], (old: any) => {
            if (!old) return old;
            return old.map((u: any) => u.id === userId ? { ...u, is_active: currentStatus } : u);
          });
          toast.error("Gagal mengubah status: " + res.error);
        }
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTeam) return toast.error('Pilih tim terlebih dahulu');
    if (!replaceNewUserId) return toast.error('Pilih pegawai pengganti');

    setIsReplacing(true);
    try {
      const res = await replaceKetuaTimByTeam(replaceTeam, replaceNewUserId);
      if (res.success) {
        toast.success('Ketua Tim berhasil diganti');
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

  return (
    <>
      <Header />
      <div className="p-4 lg:p-8 space-y-6 page-enter">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-[13.5px]" style={{ color: 'var(--sekunder)' }}>
            Kelola akun pegawai, peran, status aktif, dan atur ulang kata sandi.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="search-input w-full sm:w-64">
              <Search className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--redup)' }} />
              <input
                type="search"
                placeholder="Cari nama, NIP, atau email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => { setReplaceTeam(''); setReplaceNewUserId(''); setShowReplaceModal(true); }}
              className="btn-secondary"
            >
              <ArrowRightLeft size={15} />
              <span>Ganti ketua tim</span>
            </button>
            <button type="button" onClick={() => setShowAddModal(true)} className="btn-primary">
              <Plus size={15} />
              <span>Tambah pegawai</span>
            </button>
          </div>
        </div>

        {isPending ? (
          <div className="flex flex-col items-center justify-center py-20">
            <RefreshCw className="h-6 w-6 animate-spin mb-3" style={{ color: 'var(--aksen-tinta)' }} />
            <p className="text-[13px]" style={{ color: 'var(--sekunder)' }}>Memuat data pegawai…</p>
          </div>
        ) : (
          <div className="permukaan overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13.5px] tabular-nums">
                <thead style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)', borderBottom: '1px solid var(--garis-kuat)' }}>
                  <tr>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Pegawai</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap">Peran</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap text-center">Status</th>
                    <th className="px-4 py-3 font-medium whitespace-nowrap text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr
                      key={u.id}
                      className={`table-row border-b last:border-b-0 ${u.is_active ? '' : 'opacity-65'}`}
                      style={{ borderColor: 'var(--garis)' }}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-[13.5px]" style={{ color: 'var(--tinta)' }}>{u.full_name}</div>
                        <div className="text-[12px] mt-0.5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--redup)' }}>
                          {u.nip && <span className="mono text-[11.5px]">{u.nip}</span>}
                          <span>{u.email}</span>
                        </div>
                        {u.jabatan && (
                          <div className="text-[11.5px] font-medium mt-1 flex items-center gap-1.5" style={{ color: 'var(--aksen-tinta)' }}>
                            <Briefcase size={11} className="opacity-75 flex-shrink-0" />
                            <span>{u.jabatan}</span>
                            {u.golongan && <span style={{ color: 'var(--redup)', fontWeight: 400 }}>({u.golongan})</span>}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-medium"
                          style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
                        >
                          {u.role === 'anggota' ? 'Pegawai' : u.role === 'ketua_tim' ? `Ketua Tim ${u.managed_teams ? '— ' + u.managed_teams : (u.unit_kerja ? '— ' + u.unit_kerja : '')}` : <span className="capitalize">{u.role}</span>}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-medium"
                          style={
                            u.is_active
                              ? { background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }
                              : { background: 'var(--permukaan-halus)', color: 'var(--redup)' }
                          }
                        >
                          {u.is_active ? 'Aktif' : 'Non-aktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => handleOpenEdit(u)} title="Edit profil & jabatan" aria-label={`Edit ${u.full_name}`} className="tombol-ikon">
                            <Pencil size={15} />
                          </button>
                          {u.role === 'ketua_tim' && u.is_active && (
                            <button
                              type="button"
                              onClick={() => { setReplaceTeam(u.managed_teams || u.unit_kerja || ''); setReplaceNewUserId(''); setShowReplaceModal(true); }}
                              title="Ganti ketua tim"
                              aria-label={`Ganti ketua tim ${u.full_name}`}
                              className="tombol-ikon"
                            >
                              <ArrowRightLeft size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u.id, u.is_active, u.full_name)}
                            title={u.is_active ? "Nonaktifkan akun" : "Aktifkan akun"}
                            aria-label={u.is_active ? `Nonaktifkan ${u.full_name}` : `Aktifkan ${u.full_name}`}
                            className="tombol-ikon"
                          >
                            {u.is_active ? <XCircle size={15} /> : <CheckCircle size={15} />}
                          </button>
                          <button type="button" onClick={() => handleResetPassword(u.id, u.full_name)} title="Reset kata sandi" aria-label={`Reset kata sandi ${u.full_name}`} className="tombol-ikon">
                            <Key size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(u.id, u.full_name)}
                            title="Hapus permanen"
                            aria-label={`Hapus ${u.full_name}`}
                            className="tombol-ikon"
                            style={{ color: 'var(--bahaya-tinta)' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-14 text-center">
                        <p className="text-[14px] font-medium" style={{ color: 'var(--tinta)' }}>Tidak ada pegawai ditemukan</p>
                        <p className="text-[12.5px] mt-1" style={{ color: 'var(--redup)' }}>Coba gunakan kata kunci lain.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] sikap-fade-in">
          <div className="w-full max-w-md bg-[var(--permukaan)] rounded-[16px] p-6 border border-[var(--garis-kuat)] shadow-[var(--bayang-modal)] sikap-pop-in">
            <h3 className="text-xl font-bold mb-6 text-slate-800 dark:text-slate-100">Tambah Pegawai Baru</h3>
            <form onSubmit={handleAddEmployee} className="space-y-4 text-[13px]">
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Nama Lengkap</label>
                <input required type="text" value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">NIP</label>
                <input required type="text" value={formData.nip} onChange={e => setFormData({...formData, nip: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Email</label>
                <input required type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Password Default</label>
                <input required type="text" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Unit Kerja</label>
                <input type="text" value={formData.unit_kerja} onChange={e => setFormData({...formData, unit_kerja: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Jabatan</label>
                  <input list="jabatan-list" type="text" placeholder="Contoh: Statistisi Ahli Muda" value={formData.jabatan} onChange={e => setFormData({...formData, jabatan: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
                </div>
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Pangkat / Golongan</label>
                  <input list="golongan-list" type="text" placeholder="Contoh: Penata Tk.I, III/d" value={formData.golongan} onChange={e => setFormData({...formData, golongan: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200" />
                </div>
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Peran (Role)</label>
                <select value={formData.role} onChange={e => setFormData({...formData, role: e.target.value})} className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200">
                  <option value="anggota">Pegawai</option>
                  <option value="ketua_tim">Ketua Tim</option>
                  <option value="pimpinan">Pimpinan</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex gap-3 justify-end mt-8 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-5 py-2.5 rounded-xl font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 transition-colors">Batal</button>
                <button type="submit" disabled={isSubmitting} className="btn-primary">{isSubmitting ? 'Menyimpan...' : 'Simpan Pegawai'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReplaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] sikap-fade-in">
          <div className="w-full max-w-md bg-[var(--permukaan)] rounded-[16px] p-6 border border-[var(--garis-kuat)] shadow-[var(--bayang-modal)] sikap-pop-in">
            <h3 className="text-xl font-bold mb-2 text-slate-800 dark:text-slate-100">
              Ganti Ketua Tim
            </h3>
            <p className="text-[13px] mb-6 text-slate-500 leading-relaxed">
              Pilih tim lalu pilih pegawai penggantinya. Semua Rencana Kinerja tim ini akan dipindahkan ke pengganti.
            </p>
            <form onSubmit={handleReplaceSubmit} className="space-y-4 text-[13px]">
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Pilih Tim</label>
                <select
                  value={replaceTeam}
                  onChange={e => setReplaceTeam(e.target.value)}
                  required
                  className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Pilih Tim --</option>
                  {teams.map(t => (
                    <option key={t.tim_kerja} value={t.tim_kerja}>
                      {t.tim_kerja}
                      {t.ketua_tim_id ? ` — saat ini: ${userNameById.get(t.ketua_tim_id) || '?'}` : ' — belum ada ketua'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Pegawai Pengganti</label>
                <select
                  value={replaceNewUserId}
                  onChange={e => setReplaceNewUserId(e.target.value)}
                  required
                  className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Pilih Pegawai Aktif --</option>
                  {users
                    .filter(u => u.is_active && u.id !== (teams.find(t => t.tim_kerja === replaceTeam)?.ketua_tim_id ?? ''))
                    .map(u => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                        {u.role === 'ketua_tim' ? ' (Ketua Tim)' : u.role === 'pimpinan' ? ' (Pimpinan)' : u.role === 'admin' ? ' (Admin)' : ''}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex gap-3 justify-end mt-8 pt-2">
                <button type="button" onClick={() => setShowReplaceModal(false)} className="px-5 py-2.5 rounded-xl font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 transition-colors">Batal</button>
                <button type="submit" disabled={isReplacing} className="btn-primary">{isReplacing ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[var(--scrim)] sikap-fade-in">
          <div className="w-full max-w-sm bg-[var(--permukaan)] rounded-[16px] p-6 border border-[var(--garis-kuat)] shadow-[var(--bayang-modal)] sikap-pop-in text-center">
            <div className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-4 ${
              confirmModal.confirmStyle === 'danger' ? 'bg-[var(--danger-soft)] text-[var(--danger-text)]' :
              confirmModal.confirmStyle === 'warning' ? 'bg-[var(--warning-soft)] text-[var(--warning-text)]' :
              'bg-[var(--success-soft)] text-[var(--success-text)]'
            }`}>
              {confirmModal.confirmStyle === 'danger' ? <Trash2 size={24} /> : confirmModal.confirmStyle === 'warning' ? <XCircle size={24} /> : <CheckCircle size={24} />}
            </div>
            <h3 className="text-xl font-bold mb-2 text-slate-800 dark:text-slate-100">{confirmModal.title}</h3>
            <p className="text-[14px] text-slate-500 mb-8 leading-relaxed">
              {confirmModal.message}
            </p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))} className="px-5 py-2.5 rounded-xl font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 transition-colors w-full">
                Batal
              </button>
              <button onClick={confirmModal.onConfirm} className={`px-5 py-2.5 rounded-xl font-medium text-white transition-colors w-full shadow-md ${
                confirmModal.confirmStyle === 'danger' ? 'bg-[var(--danger)] hover:opacity-90' :
                confirmModal.confirmStyle === 'warning' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20' :
                'bg-[var(--secondary-strong)] hover:opacity-90 text-white'
              }`}>
                {confirmModal.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Pegawai Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] sikap-fade-in">
          <div className="w-full max-w-lg bg-[var(--permukaan)] rounded-[16px] p-6 border border-[var(--garis-kuat)] shadow-[var(--bayang-modal)] sikap-pop-in max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">Edit Profil Pegawai</h3>
                <p className="text-xs text-slate-500 mt-0.5">Ubah nama, NIP, jabatan, golongan, atau peran pegawai</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleEditEmployee} className="space-y-4 text-[13px]">
              <div>
                <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Nama Lengkap</label>
                <input
                  required
                  type="text"
                  value={editFormData.full_name}
                  onChange={e => setEditFormData({ ...editFormData, full_name: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">NIP</label>
                  <input
                    type="text"
                    value={editFormData.nip}
                    onChange={e => setEditFormData({ ...editFormData, nip: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Email (Hanya Baca)</label>
                  <input
                    type="email"
                    disabled
                    value={editFormData.email}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/20 text-slate-400 rounded-xl px-4 py-2.5 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Jabatan</label>
                  <input
                    list="jabatan-list"
                    type="text"
                    placeholder="Contoh: Statistisi Ahli Muda"
                    value={editFormData.jabatan}
                    onChange={e => setEditFormData({ ...editFormData, jabatan: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Pangkat / Golongan</label>
                  <input
                    list="golongan-list"
                    type="text"
                    placeholder="Contoh: Penata Tk.I, III/d"
                    value={editFormData.golongan}
                    onChange={e => setEditFormData({ ...editFormData, golongan: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Unit Kerja</label>
                  <input
                    type="text"
                    value={editFormData.unit_kerja}
                    onChange={e => setEditFormData({ ...editFormData, unit_kerja: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 font-medium text-slate-600 dark:text-slate-400">Peran (Role)</label>
                  <select
                    value={editFormData.role}
                    onChange={e => setEditFormData({ ...editFormData, role: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-[var(--primary-ring)] focus:bg-white dark:focus:bg-slate-900 transition-all text-slate-800 dark:text-slate-200"
                  >
                    <option value="anggota">Pegawai</option>
                    <option value="ketua_tim">Ketua Tim</option>
                    <option value="pimpinan">Pimpinan</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 justify-end mt-8 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-5 py-2.5 rounded-xl font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="btn-primary"
                >
                  {isEditing ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Datalist Master References */}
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
