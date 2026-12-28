'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { CalendarPreview } from '@/components/ckp/calendar-preview';
import { calculateCalendarCoverage } from '@/lib/ckp-calendar-utils';
import { cn } from '@/lib/utils';
import {
  deleteBuatCkpDraftAction,
  getBuatCkpContextAction,
  saveBuatCkpDraftAction,
  submitBuatCkpAction,
  type AturanKunci,
  type BuatCkpContext,
  type KamusEntry,
  type SubRkPilihan,
} from '@/app/actions/buat-ckp';
import { hitungUlangRk, masalahBaris, susunBaris, urutkanBaris, type DraftRow } from '@/lib/ckp-builder/draft.mjs';
import { BULAN } from '@/lib/ckp-builder/parser.mjs';
import {
  type DriveToken,
  DriveError,
  ensureFolder,
  folderLink,
  getDriveUser,
  preloadGoogle,
  requestDriveToken,
  shareAnyoneWithLink,
  uploadToDrive,
} from '@/lib/buat-ckp/google-drive';
import { PRESETS, type Preset, baseName, prepareFile } from '@/lib/buat-ckp/compress';
import { collectItems, type CollectResult, type SourceItem } from '@/lib/buat-ckp/source';
import { RkPicker } from './_rk-picker';
import { DateRangePicker, PeriodPicker } from './_date-picker';
import { AddRkDialog } from './_add-rk-dialog';
import { SettingsDialog } from './_settings-dialog';

function AutoTextarea({
  value,
  onChange,
  ...props
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      {...props}
    />
  );
}

const NAMA_BULAN = Object.values(BULAN).map((b) => b.nama);
const pad = (n: number) => String(n).padStart(2, '0');

/** Periode CKP yang sedang berjalan (bulan ke-1/2 triwulan berakhir tgl 25). */
function periodeSekarang() {
  const now = new Date();
  let bulan = now.getMonth() + 1;
  let tahun = now.getFullYear();
  if (now.getDate() > 25 && bulan % 3 !== 0) bulan += 1;
  if (bulan > 12) {
    bulan = 1;
    tahun += 1;
  }
  return { bulan, tahun };
}

/** Token Google tersisa < 2 menit (di luar komponen: Date.now tidak boleh dipanggil saat render). */
function tokenHampirHabis(token: DriveToken) {
  return token.expiresAt - Date.now() < 2 * 60 * 1000;
}

function tanggalPendek(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${NAMA_BULAN[Number(m[2]) - 1].slice(0, 3)} ${m[1]}` : '';
}

function pisahkanRk(ctx: BuatCkpContext | null) {
  const semua = ctx?.subRks ?? [];
  const resmi = [...new Set(semua.filter((s) => s.resmi).map((s) => s.kegiatan_nama))];
  const nama = [...new Set(semua.map((s) => s.kegiatan_nama))];
  // Tanpa Sub-RK resmi sama sekali (data lama), pakai semua agar tetap bisa memilih.
  const rkList = resmi.length ? resmi : nama;
  return { rkList, rkLain: nama.filter((n) => !rkList.includes(n)), rkSet: new Set(nama) };
}

type UploadStatus = 'waiting' | 'working' | 'done' | 'failed';
type UploadItem = { id: string; name: string; status: UploadStatus; error?: string };

export default function BuatCkpClient({ googleClientId }: { googleClientId: string }) {
  const router = useRouter();
  const [awal] = useState(periodeSekarang);
  const [bulan, setBulan] = useState(awal.bulan);
  const [tahun, setTahun] = useState(awal.tahun);
  const [ctx, setCtx] = useState<BuatCkpContext | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== `${tahun}-${bulan}`;

  const [rows, setRows] = useState<DraftRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [kamus, setKamus] = useState<KamusEntry[]>([]);
  const [rkKeywords, setRkKeywords] = useState<AturanKunci[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(false);

  // ── Muat konteks per periode ─────────────────────────────────
  useEffect(() => {
    let batal = false;
    getBuatCkpContextAction(bulan, tahun).then((result) => {
      if (batal) return;
      setLoadedKey(`${tahun}-${bulan}`);
      if (!result.ok) {
        setCtx(null);
        setLoadError(result.error);
        return;
      }
      setLoadError('');
      const c = result.context;
      dirtyRef.current = false;
      setCtx(c);
      // Draft lama bisa berisi usulan RK dari nama kegiatan lama; susun ulang
      // usulan yang bukan pilihan manual memakai Sub-RK resmi saja.
      const { rkList: resmi } = pisahkanRk(c);
      const resmiSet = new Set(resmi);
      const perluUlang = c.draft.rows.some((r) => !r.rkManual && r.rk && !resmiSet.has(r.rk));
      if (perluUlang) {
        dirtyRef.current = true;
        setRows(hitungUlangRk(c.draft.rows, { rkList: resmi, aturanKustom: c.settings.rkKeywords }));
      } else {
        setRows(c.draft.rows);
      }
      setDriveFolderId(c.draft.driveFolderId);
      setSavedAt(c.draft.updatedAt);
      setKamus(c.settings.kamus);
      setRkKeywords(c.settings.rkKeywords);
      setSelected(new Set());
    });
    return () => {
      batal = true;
    };
  }, [bulan, tahun]);

  // Sub-RK resmi dipakai untuk pilihan utama + usulan otomatis. Sisanya (nama
  // kegiatan dari CKP lama yang ikut tercatat) hanya bisa dipilih manual.
  const { rkList, rkLain, rkSet } = useMemo(() => pisahkanRk(ctx), [ctx]);

  function ubahRows(updater: (prev: DraftRow[]) => DraftRow[]) {
    dirtyRef.current = true;
    setRows(updater);
  }

  // ── Simpan otomatis ──────────────────────────────────────────
  const latest = useRef({ rows, driveFolderId, bulan, tahun });
  useEffect(() => {
    latest.current = { rows, driveFolderId, bulan, tahun };
  }, [rows, driveFolderId, bulan, tahun]);

  async function simpanSekarang() {
    if (!dirtyRef.current) return true;
    dirtyRef.current = false;
    setSaving(true);
    const s = latest.current;
    const result = await saveBuatCkpDraftAction({ bulan: s.bulan, tahun: s.tahun, rows: s.rows, driveFolderId: s.driveFolderId });
    setSaving(false);
    if (!result.ok) {
      dirtyRef.current = true;
      toast.error(result.error);
      return false;
    }
    setSavedAt(result.updatedAt);
    return true;
  }

  useEffect(() => {
    if (!dirtyRef.current || !ctx) return;
    const timer = window.setTimeout(() => void simpanSekarang(), 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, driveFolderId]);

  async function gantiPeriode(nextBulan: number, nextTahun: number) {
    await simpanSekarang();
    setWizardStep(1);
    setBulan(nextBulan);
    setTahun(nextTahun);
  }

  // ── Google Drive ─────────────────────────────────────────────
  const [token, setToken] = useState<DriveToken | null>(null);
  const [driveEmail, setDriveEmail] = useState('');
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (googleClientId) preloadGoogle();
  }, [googleClientId]);

  async function hubungkanDrive() {
    setConnecting(true);
    try {
      const next = await requestDriveToken(googleClientId, token ? '' : 'select_account');
      setToken(next);
      setDriveEmail((await getDriveUser(next)).email);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menghubungkan Google Drive.');
    } finally {
      setConnecting(false);
    }
  }

  // ── Unggah bukti dukung ──────────────────────────────────────
  const [preset, setPreset] = useState<Preset>('standar');
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [uploading, setUploading] = useState(false);
  // Peringatkan sebelum menutup tab bila draft belum tersimpan / unggah berjalan.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || uploading) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);
  const sources = useRef(new Map<string, SourceItem>());
  const collectRef = useRef<CollectResult | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    folderInputRef.current?.setAttribute('webkitdirectory', '');
  }, []);
  useEffect(() => () => void collectRef.current?.close(), []);

  function patchUpload(id: string, change: Partial<UploadItem>) {
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));
  }

  async function pilihFile(fileList: FileList | null) {
    const files = fileList ? Array.from(fileList) : [];
    if (!files.length || !ctx) return;
    if (!token) {
      toast.error('Hubungkan Google Drive dulu.');
      return;
    }
    try {
      await collectRef.current?.close();
      const result = await collectItems(files);
      collectRef.current = result;
      const sudahAda = new Set(rows.map((r) => r.namaFile.toLowerCase()));
      const baru = result.items.filter((item) => !sudahAda.has(baseName(item.path).toLowerCase()));
      const dilewati = result.items.length - baru.length;
      if (dilewati) toast(`${dilewati} file sudah ada di draft, dilewati.`);
      if (!baru.length) return;
      sources.current = new Map(baru.map((item) => [item.id, item]));
      const daftar = baru.map((item) => ({ id: item.id, name: baseName(item.path), status: 'waiting' as const }));
      setUploads(daftar);
      void jalankan(daftar.map((d) => d.id));
    } catch (error) {
      toast.error(error instanceof Error ? `Gagal membaca file: ${error.message}` : 'Gagal membaca file.');
    }
  }

  async function jalankan(ids: string[]) {
    if (!token || !ctx) return;
    if (tokenHampirHabis(token)) {
      toast.error('Login Google hampir kedaluwarsa. Klik Hubungkan ulang dulu.');
      return;
    }
    setUploading(true);
    let stop = false;
    try {
      let folder = driveFolderId;
      if (!folder) {
        const root = await ensureFolder(token, 'CKP SIKAP');
        folder = await ensureFolder(token, `${tahun}-${pad(bulan)} ${NAMA_BULAN[bulan - 1]}`, root);
        dirtyRef.current = true;
        setDriveFolderId(folder);
      }
      const target = folder;
      const queue = [...ids];
      const ctxBaris = { kamus, rkList, aturanKustom: rkKeywords, tahunDefault: tahun };
      await Promise.all(
        Array.from({ length: Math.min(3, queue.length) }, async () => {
          while (queue.length && !stop) {
            const id = queue.shift();
            const source = id ? sources.current.get(id) : null;
            if (!id || !source) continue;
            patchUpload(id, { status: 'working', error: undefined });
            try {
              const prepared = await prepareFile(await source.read(), source.path, preset);
              const uploaded = await uploadToDrive(token, prepared.blob, prepared.name, target);
              await shareAnyoneWithLink(token, uploaded.id);
              const row = susunBaris(
                { namaFile: baseName(source.path), fileId: uploaded.id, link: uploaded.webViewLink },
                ctxBaris,
              );
              ubahRows((prev) => [...prev, row].sort(urutkanBaris));
              patchUpload(id, { status: 'done' });
            } catch (error) {
              if (error instanceof DriveError && error.status === 401) stop = true;
              patchUpload(id, { status: 'failed', error: error instanceof Error ? error.message : String(error) });
            }
          }
        }),
      );
      if (stop) toast.error('Login Google kedaluwarsa. Hubungkan ulang, lalu klik Ulangi.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyiapkan folder di Drive.');
    } finally {
      setUploading(false);
      void simpanSekarang();
    }
  }

  const uploadStats = useMemo(() => {
    const done = uploads.filter((u) => u.status === 'done').length;
    const failed = uploads.filter((u) => u.status === 'failed' || u.status === 'waiting').length;
    return { done, failed, total: uploads.length };
  }, [uploads]);

  // ── Draft ────────────────────────────────────────────────────
  const [filter, setFilter] = useState<'semua' | 'masalah'>('semua');
  const [showSettings, setShowSettings] = useState(false);
  const [serverIssues, setServerIssues] = useState<Record<string, string[]>>({});

  const issues = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!ctx) return map;
    for (const row of rows) {
      const m = masalahBaris(row, { rkSet, periodeMulai: ctx.periode.mulai, periodeSelesai: ctx.periode.selesai });
      if (m.length) map.set(row.id, m);
    }
    return map;
  }, [rows, rkSet, ctx]);

  const tampil = filter === 'masalah' ? rows.filter((r) => issues.has(r.id) || r.perluReview) : rows;

  function ubahBaris(id: string, change: Partial<DraftRow>) {
    ubahRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...change, perluReview: false } : r)));
    setServerIssues((s) => {
      if (!s[id]) return s;
      const next = { ...s };
      delete next[id];
      return next;
    });
  }

  function hapusBaris(ids: string[]) {
    const set = new Set(ids);
    ubahRows((prev) => prev.filter((r) => !set.has(r.id)));
    setSelected(new Set());
  }

  function terapkanRk(rk: string) {
    ubahRows((prev) => prev.map((r) => (selected.has(r.id) ? { ...r, rk, rkManual: true, perluReview: false } : r)));
    toast.success(`RK diterapkan ke ${selected.size} baris.`);
    setSelected(new Set());
  }

  const [addRkTarget, setAddRkTarget] = useState<
    { mode: 'row'; rowId: string; initialName: string } | { mode: 'bulk'; initialName: string } | null
  >(null);

  function handleSubRkCreated(subRk: SubRkPilihan) {
    setCtx((prev) => {
      if (!prev) return prev;
      const sudahAda = prev.subRks.some((s) => s.kegiatan_nama === subRk.kegiatan_nama && s.rk_id === subRk.rk_id);
      if (sudahAda) return prev;
      const nextSubRks = [...prev.subRks, subRk].sort((a, b) => a.kegiatan_nama.localeCompare(b.kegiatan_nama));
      return { ...prev, subRks: nextSubRks };
    });
    if (addRkTarget?.mode === 'row') {
      ubahBaris(addRkTarget.rowId, { rk: subRk.kegiatan_nama, rkManual: true });
    } else if (addRkTarget?.mode === 'bulk') {
      terapkanRk(subRk.kegiatan_nama);
    }
    setAddRkTarget(null);
  }

  function hitungUlang() {
    ubahRows((prev) => hitungUlangRk(prev, { rkList, aturanKustom: rkKeywords }));
    toast.success('Usulan RK disusun ulang (pilihan manual tidak diubah).');
  }

  async function hapusDraft() {
    if (!window.confirm('Hapus seluruh draft periode ini? File di Google Drive tidak ikut terhapus.')) return;
    const result = await deleteBuatCkpDraftAction(bulan, tahun);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    dirtyRef.current = false;
    setRows([]);
    setUploads([]);
    toast.success('Draft dihapus.');
  }

  // ── Wizard & Submit ──────────────────────────────────────────
  // Step 1 = Unggah & Draft, Step 2 = Konfirmasi Kalender & Submit
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);
  const clientUploadId = useRef('');

  const ringkasanRk = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of rows) count.set(r.rk, (count.get(r.rk) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const bisaSubmit = Boolean(ctx && rows.length > 0 && issues.size === 0 && !ctx.periode.locked && !uploading);

  function lanjutKonfirmasi() {
    if (!bisaSubmit) return;
    clientUploadId.current = crypto.randomUUID();
    void simpanSekarang();
    setWizardStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function kembaliKeDraft() {
    if (submitting) return;
    setWizardStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submit() {
    if (!ctx) return;
    if (!clientUploadId.current) clientUploadId.current = crypto.randomUUID();
    setSubmitting(true);
    await simpanSekarang();
    const result = await submitBuatCkpAction({ bulan, tahun, rows, clientUploadId: clientUploadId.current });
    setSubmitting(false);
    if (!result.ok) {
      if (result.rowIssues) {
        setServerIssues(Object.fromEntries(result.rowIssues.map((r) => [r.id, r.masalah])));
        setWizardStep(1);
      }
      toast.error(result.unmatchedRks?.length ? `${result.error} (${result.unmatchedRks.join('; ')})` : result.error);
      return;
    }
    dirtyRef.current = false;
    toast.success(result.duplicate ? 'CKP ini sudah pernah tersubmit.' : `CKP ${NAMA_BULAN[bulan - 1]} tersubmit (versi ${result.version ?? '-'}).`);
    router.push(`/pegawai/ckp/${result.uploadId}` as Route);
  }

  // ── Tampilan ─────────────────────────────────────────────────
  const masalahCount = issues.size;
  const calendarEntries = useMemo(
    () =>
      rows.map((r) => ({
        tanggal_mulai: r.tanggalMulai || null,
        tanggal_selesai: r.tanggalSelesai || r.tanggalMulai || null,
        kegiatan: r.kegiatan,
        rencana_kinerja: r.rk,
        data_dukung: r.link,
      })),
    [rows],
  );
  const calendarCoverage = useMemo(() => {
    if (rows.length === 0) return null;
    return calculateCalendarCoverage(bulan, tahun, calendarEntries);
  }, [bulan, tahun, calendarEntries, rows.length]);

  return (
    <>
      <Header />
      <div className="w-full space-y-5 px-5 sm:px-6 lg:px-8 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* ── Stepper: Unggah & Draft → Konfirmasi & Submit (judul sudah di topbar) ── */}
          <ol className="flex items-center gap-0" aria-label="Langkah buat CKP">
            {[
              { n: 1 as const, label: 'Unggah & Draft' },
              { n: 2 as const, label: 'Konfirmasi & Submit' },
            ].map((s, i, arr) => (
              <React.Fragment key={s.n}>
                {i > 0 && (
                  <div
                    className="mx-2 h-0.5 w-10 rounded-full transition-colors sm:mx-3 sm:w-14"
                    style={{ background: wizardStep > s.n - 1 ? 'var(--aksen)' : 'var(--garis-kuat)' }}
                    aria-hidden="true"
                  />
                )}
                <li className="flex items-center gap-2">
                  <span
                    className="angka-tabular flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold transition-colors"
                    style={
                      wizardStep === s.n
                        ? { background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }
                        : wizardStep > s.n
                          ? { background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }
                          : { background: 'var(--kontrol)', color: 'var(--redup)' }
                    }
                    aria-current={wizardStep === s.n ? 'step' : undefined}
                  >
                    {wizardStep > s.n ? <Check className="h-3.5 w-3.5" /> : s.n}
                  </span>
                  <span
                    className="text-[13.5px] font-medium"
                    style={{ color: wizardStep === s.n ? 'var(--tinta)' : 'var(--sekunder)' }}
                  >
                    {s.label}
                  </span>
                </li>
                {i < arr.length - 1 && <span className="sr-only">lalu</span>}
              </React.Fragment>
            ))}
          </ol>
          <div className="w-52">
            <PeriodPicker
              bulan={bulan}
              tahun={tahun}
              disabled={uploading || submitting}
              onChange={(bl, th) => void gantiPeriode(bl, th)}
            />
            {ctx && (
              <p className="mt-1.5 text-right text-[12.5px] font-medium angka-tabular" style={{ color: 'var(--sekunder)' }}>
                {tanggalPendek(ctx.periode.mulai)} – {tanggalPendek(ctx.periode.selesai)}
              </p>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat data periode…
          </div>
        ) : loadError || !ctx ? (
          <div className="flex gap-3 rounded-xl border border-[var(--danger)] p-4 text-sm text-[var(--text-primary)]">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--danger)]" /> {loadError || 'Gagal memuat data.'}
          </div>
        ) : (
          <>
            {ctx.periode.locked && (
              <div className="flex gap-3 rounded-xl border border-[var(--warning)] p-4 text-sm text-[var(--text-primary)]">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--warning)]" /> Periode ini dikunci admin. Draft tetap bisa
                disusun, tetapi belum bisa disubmit.
              </div>
            )}
            {rkList.length === 0 && (
              <div className="flex gap-3 rounded-xl border border-[var(--warning)] p-4 text-sm text-[var(--text-primary)]">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--warning)]" /> Anda belum punya Sub-RK untuk tahun {tahun}.
                Tambahkan dulu di menu Rencana Kinerja atau hubungi ketua tim.
              </div>
            )}

            {wizardStep === 1 && (
            <>
            {/* 1. Unggah */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-[15px] font-semibold">
                      <SikapIcon name="upload" size={17} style={{ color: 'var(--aksen-tinta)' }} />
                      <span>Bukti Dukung</span>
                    </CardTitle>
                    <CardDescription className="text-[13.5px] font-medium mt-1" style={{ color: 'var(--sekunder)' }}>
                      Format nama file:{' '}
                      <code
                        className="mono rounded-[6px] px-1.5 py-0.5 text-[12.5px] font-medium"
                        style={{ background: 'var(--permukaan-halus)', color: 'var(--tinta)' }}
                      >
                        21 Oktober_Nama kegiatan.jpg
                      </code>
                    </CardDescription>
                  </div>
                  {!googleClientId ? (
                    <span className="text-[13px] font-medium text-[var(--warning)]">Google Client ID belum diatur admin</span>
                  ) : token ? (
                    <div className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-[var(--sekunder)]">
                      <span className="inline-flex items-center gap-1.5 text-[var(--tinta)]">
                        <SikapIcon name="check" size={15} style={{ color: 'var(--ok-tinta)' }} /> {driveEmail}
                      </span>
                      {driveFolderId && (
                        <a href={folderLink(driveFolderId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--aksen-tinta)] hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" /> Folder
                        </a>
                      )}
                      <Button size="sm" variant="ghost" onClick={hubungkanDrive} loading={connecting} disabled={uploading}>
                        Ganti
                      </Button>
                    </div>
                  ) : (
                    <Button onClick={hubungkanDrive} loading={connecting}>
                      <HardDrive className="h-4 w-4" /> Hubungkan Google Drive
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className={cn('btn-secondary cursor-pointer', (!token || uploading) && 'pointer-events-none opacity-50')}>
                    <SikapIcon name="upload" size={15} />
                    <span>Pilih ZIP / foto</span>
                    <input
                      type="file"
                      multiple
                      accept=".zip,image/*,.heic,.heif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                      className="sr-only"
                      onChange={(event) => {
                        void pilihFile(event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <label className={cn('btn-secondary cursor-pointer', (!token || uploading) && 'pointer-events-none opacity-50')}>
                    <SikapIcon name="folder" size={15} />
                    <span>Pilih folder</span>
                    <input
                      ref={folderInputRef}
                      type="file"
                      multiple
                      className="sr-only"
                      onChange={(event) => {
                        void pilihFile(event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <div className="w-56">
                    <Select
                      aria-label="Kualitas foto"
                      value={preset}
                      disabled={uploading}
                      className="font-medium"
                      onChange={(event) => setPreset(event.target.value as Preset)}
                      options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: `Kualitas: ${PRESETS[k].label}` }))}
                    />
                  </div>
                </div>

                {uploads.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-primary)]">
                      {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {uploadStats.done} dari {uploadStats.total} file masuk draft
                      {!uploading && uploadStats.failed > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void jalankan(uploads.filter((u) => u.status !== 'done').map((u) => u.id))}
                        >
                          <RotateCcw className="h-4 w-4" /> Ulangi {uploadStats.failed} yang gagal
                        </Button>
                      )}
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--sand-subtle)]">
                      <div className="h-full bg-[var(--primary)] transition-all" style={{ width: `${(uploadStats.done / uploadStats.total) * 100}%` }} />
                    </div>
                    {uploads.some((u) => u.status === 'failed') && (
                      <ul className="space-y-1 text-xs text-[var(--danger)]">
                        {uploads
                          .filter((u) => u.status === 'failed')
                          .slice(0, 10)
                          .map((u) => (
                            <li key={u.id}>
                              {u.name}: {u.error}
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 2. Draft */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <CardTitle className="flex items-center gap-2 text-[15px] font-semibold">
                      <SikapIcon name="file" size={17} style={{ color: 'var(--aksen-tinta)' }} />
                      <span>Draft</span>
                      {rows.length > 0 && (
                        <span className="angka-tabular rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}>
                          {rows.length}
                        </span>
                      )}
                    </CardTitle>
                    {(saving || savedAt) && (
                      <span className="text-[12.5px] font-medium" style={{ color: 'var(--redup)' }}>
                        {saving
                          ? 'Menyimpan…'
                          : `Tersimpan ${new Date(savedAt!).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className="btn-secondary !h-8 !text-[13px]" onClick={() => setShowSettings(true)}>
                      <Settings2 className="h-4 w-4" /> Pengaturan
                    </button>
                    {rows.length > 0 && (
                      <>
                        <button type="button" className="btn-secondary !h-8 !text-[13px]" onClick={hitungUlang}>
                          <RefreshCw className="h-3.5 w-3.5" /> Hitung ulang RK
                        </button>
                        <button type="button" className="btn-secondary !h-8 !text-[13px]" onClick={hapusDraft} disabled={uploading}>
                          <Trash2 className="h-3.5 w-3.5" /> Hapus
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">

                {rows.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => setFilter('semua')}
                      className={cn('rounded-full px-3 py-1', filter === 'semua' ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-secondary)]')}
                    >
                      Semua ({rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilter('masalah')}
                      className={cn('rounded-full px-3 py-1', filter === 'masalah' ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-secondary)]')}
                    >
                      Perlu dicek ({rows.filter((r) => issues.has(r.id) || r.perluReview).length})
                    </button>
                    {selected.size > 0 && (
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <span className="text-[var(--text-secondary)]">{selected.size} dipilih:</span>
                        <div className="w-full sm:w-96">
                          <RkPicker
                            value=""
                            options={rkList}
                            extraOptions={rkLain}
                            onChange={terapkanRk}
                            onAddNew={(initialName) => setAddRkTarget({ mode: 'bulk', initialName })}
                            placeholder="Terapkan RK ke baris terpilih…"
                          />
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => hapusBaris([...selected])}>
                          <Trash2 className="h-4 w-4" /> Hapus
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {rows.length === 0 ? (
                  <div
                    className="rounded-[12px] border border-dashed p-8 text-center text-[13.5px] font-medium"
                    style={{ borderColor: 'var(--garis-kuat)', color: 'var(--sekunder)' }}
                  >
                    Draft masih kosong. Unggah bukti dukung di atas.
                  </div>
                ) : (
                  <div className="w-full min-w-0 overflow-hidden rounded-[12px] border" style={{ borderColor: 'var(--garis)' }}>
                    {/* table-fixed + w-full: kolom selalu muat di lebar layar, tidak bisa digeser ke samping. */}
                    <table className="w-full table-fixed border-collapse text-left text-[13.5px]">
                      {/* Lebar kolom ditentukan di <th> (table-fixed). Di layar sempit kolom
                          Tanggal dan RK disembunyikan; isinya pindah ke sel Kegiatan. */}
                      <thead className="text-[13px] font-medium" style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}>
                        <tr>
                          <th className="w-10 px-3 py-2">
                            <input
                              type="checkbox"
                              aria-label="Pilih semua baris"
                              checked={tampil.length > 0 && tampil.every((r) => selected.has(r.id))}
                              onChange={(event) => setSelected(event.target.checked ? new Set(tampil.map((r) => r.id)) : new Set())}
                            />
                          </th>
                          <th className="w-[152px] px-2 py-2 font-medium max-md:hidden">Tanggal</th>
                          <th className="w-[42%] px-2 py-2 font-medium max-md:w-auto">
                            Kegiatan<span className="md:hidden"> &amp; Rencana Kinerja</span>
                          </th>
                          <th className="px-2 py-2 font-medium max-md:hidden">Rencana Kinerja (Sub-RK)</th>
                          <th className="w-[76px] px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {tampil.map((row) => {
                          const m = [...(issues.get(row.id) ?? []), ...(serverIssues[row.id] ?? [])];
                          const tanggal = (
                            <DateRangePicker
                              mulai={row.tanggalMulai}
                              selesai={row.tanggalSelesai}
                              invalid={m.some((x) => x.toLowerCase().includes('tanggal'))}
                              onChange={(next) => ubahBaris(row.id, next)}
                            />
                          );
                          return (
                            <tr
                              key={row.id}
                              className={cn(
                                'border-t border-[var(--sand-border)] align-top',
                                m.length > 0 && 'bg-[color-mix(in_srgb,var(--danger)_6%,transparent)]',
                              )}
                            >
                              <td className="px-3 py-3">
                                <input
                                  type="checkbox"
                                  aria-label={`Pilih ${row.namaFile}`}
                                  checked={selected.has(row.id)}
                                  onChange={(event) =>
                                    setSelected((s) => {
                                      const next = new Set(s);
                                      if (event.target.checked) next.add(row.id);
                                      else next.delete(row.id);
                                      return next;
                                    })
                                  }
                                />
                              </td>
                              <td className="px-2 py-2 max-md:hidden">{tanggal}</td>
                              <td className="px-2 py-2">
                                {/* Di layar sempit kolom tanggal disembunyikan dan tanggal tampil di sini. */}
                                <div className="mb-2 md:hidden">{tanggal}</div>
                                <AutoTextarea
                                  aria-label="Kegiatan"
                                  value={row.kegiatan}
                                  onChange={(kegiatan) => ubahBaris(row.id, { kegiatan })}
                                  className="block w-full resize-none overflow-hidden rounded-lg border border-[var(--sand-border)] bg-[var(--card-bg)] px-2.5 py-1.5 text-[13px] leading-snug text-[var(--text-primary)] outline-none focus:border-[var(--primary)]"
                                />
                                {(m.length > 0 || (row.perluReview && row.alasan)) && (
                                  <div className="mt-1 text-xs text-[var(--danger)]">{m.length ? m.join(' · ') : row.alasan}</div>
                                )}
                                <div className="mt-2 md:hidden">
                                  <RkPicker
                                    value={row.rk}
                                    options={rkList}
                                    extraOptions={rkLain}
                                    usulan={row.usulan}
                                    invalid={m.some((x) => x.startsWith('RK'))}
                                    onChange={(rk) => ubahBaris(row.id, { rk, rkManual: true })}
                                    onAddNew={(initialName) => setAddRkTarget({ mode: 'row', rowId: row.id, initialName })}
                                    className="px-2.5 py-1.5 text-[13px] leading-snug"
                                  />
                                </div>
                              </td>
                              <td className="px-2 py-2 max-md:hidden">
                                <RkPicker
                                  value={row.rk}
                                  options={rkList}
                                  extraOptions={rkLain}
                                  usulan={row.usulan}
                                  invalid={m.some((x) => x.startsWith('RK'))}
                                  onChange={(rk) => ubahBaris(row.id, { rk, rkManual: true })}
                                  onAddNew={(initialName) => setAddRkTarget({ mode: 'row', rowId: row.id, initialName })}
                                  className="px-2.5 py-1.5 text-[13px] leading-snug"
                                />
                              </td>
                              <td className="px-1 py-2">
                                <div className="flex items-center justify-end gap-0.5">
                                  {row.link && (
                                    <a
                                      href={row.link}
                                      target="_blank"
                                      rel="noreferrer"
                                      aria-label={`Lihat bukti ${row.namaFile}`}
                                      title={`Lihat bukti: ${row.namaFile}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--sand-subtle)] hover:text-[var(--primary)]"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </a>
                                  )}
                                  <Button size="icon-sm" variant="ghost" aria-label="Hapus baris" title="Hapus dari draft (file di Drive tetap ada)" onClick={() => hapusBaris([row.id])}>
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {rows.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sand-border)] pt-4">
                    <div className="text-sm text-[var(--text-secondary)]">
                      {masalahCount > 0 ? (
                        <span className="text-[var(--danger)]">{masalahCount} baris perlu diperbaiki sebelum submit.</span>
                      ) : (
                        <span className="text-[var(--secondary-strong)]">Semua baris valid.</span>
                      )}
                    </div>
                    <Button disabled={!bisaSubmit} onClick={lanjutKonfirmasi}>
                      Lanjut ke Konfirmasi <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
            </>
            )}

            {wizardStep === 2 && (
            <>
              <div>
                <button
                  type="button"
                  onClick={kembaliKeDraft}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium transition-all disabled:opacity-50"
                  style={{ background: 'var(--neu-surface)', color: 'var(--text-secondary)', boxShadow: 'var(--neu-raised-sm)' }}
                >
                  <ArrowLeft className="h-4 w-4" /> Kembali ke Draft
                </button>
              </div>

              {/* Preview Kalender Kerja Periode */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CalendarDays className="h-4 w-4" style={{ color: 'var(--primary)' }} />
                    Konfirmasi Kalender Kerja
                  </CardTitle>
                  <CardDescription>
                    Pastikan tidak ada hari kerja yang terlewat sebelum submit.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <CalendarPreview bulan={bulan} tahun={tahun} entries={calendarEntries} />
                </CardContent>
              </Card>

              {/* Ringkasan RK & Tombol Submit */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4" style={{ color: 'var(--primary)' }} />
                    Ringkasan Rencana Kinerja
                  </CardTitle>
                  <CardDescription>
                    {rows.length} kegiatan siap dikirim ke ketua tim.
                    {ctx.lastUpload ? ` CKP versi ${ctx.lastUpload.version} akan diarsipkan.` : ''}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <div className="mb-2 flex justify-between px-3 text-xs font-medium text-[var(--text-secondary)]">
                      <span>Rencana Kinerja (Sub-RK)</span>
                      <span>Kegiatan</span>
                    </div>
                    <ul className="max-h-72 divide-y divide-[var(--sand-border)] overflow-y-auto rounded-xl border border-[var(--sand-border)] text-sm">
                      {ringkasanRk.map(([rk, n]) => (
                        <li key={rk} className="flex items-start justify-between gap-4 px-3 py-2 text-[var(--text-primary)]">
                          <span>{rk}</span>
                          <span className="min-w-6 shrink-0 rounded-full bg-[var(--sand-subtle)] px-2 text-center text-xs font-medium leading-6 tabular-nums">
                            {n}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-col items-center justify-between gap-4 border-t pt-4 sm:flex-row" style={{ borderColor: 'var(--border)' }}>
                    {calendarCoverage && calendarCoverage.emptyWorkDays.length > 0 ? (
                      <span className="text-xs" style={{ color: 'var(--tertiary-text)' }}>
                        * Terdapat <strong>{calendarCoverage.emptyWorkDays.length} hari kerja belum terisi</strong> (tetap dapat disubmit jika merupakan tanggal merah/hari libur).
                      </span>
                    ) : (
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Seluruh hari kerja telah terisi kegiatan.
                      </span>
                    )}

                    <Button
                      onClick={submit}
                      loading={submitting}
                      disabled={!bisaSubmit || submitting}
                      size="lg"
                      className="w-full sm:w-auto"
                    >
                      <Send className="h-4 w-4" />
                      {submitting ? 'Mengirim CKP...' : `Submit CKP ${NAMA_BULAN[bulan - 1]} ${tahun}`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
            )}
          </>
        )}
      </div>

      {addRkTarget && ctx && (
        <AddRkDialog
          open
          onClose={() => setAddRkTarget(null)}
          initialName={addRkTarget.initialName}
          parentRks={ctx.rks}
          tahun={tahun}
          onCreated={handleSubRkCreated}
        />
      )}

      {showSettings && (
        <SettingsDialog
          open={showSettings}
          onClose={() => setShowSettings(false)}
          kamus={kamus}
          rkKeywords={rkKeywords}
          rkList={rkList}
          rkLain={rkLain}
          onSaved={(value) => {
            setKamus(value.kamus);
            setRkKeywords(value.rkKeywords);
          }}
        />
      )}
    </>
  );
}
