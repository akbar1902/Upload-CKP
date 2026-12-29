'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  KeyRound,
  MonitorSmartphone,
  Puzzle,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Header } from '@/components/layout/header';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EXTENSION_VERSION, EXTENSION_ZIP_PATH } from '@/lib/extension-release';
import {
  createIntegrationTokenAction,
  listIntegrationTokensAction,
  revokeIntegrationTokenAction,
  type IntegrationTokenRow,
} from '@/app/actions/integration';
import {
  VisualDeveloperMode,
  VisualEkstrakZip,
  VisualIsiKipapp,
  VisualLoadUnpacked,
  VisualNamaFile,
  VisualPeringatanGoogle,
  VisualPinExtension,
} from './_visuals';

function formatTanggal(value: string | null) {
  if (!value) return 'Belum pernah dipakai';
  try {
    return new Date(value).toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function StepNumber({ n }: { n: number }) {
  return (
    <span
      className="grid size-8 shrink-0 place-items-center rounded-full text-[13.5px] font-semibold angka-tabular"
      style={{
        background: 'var(--aksen)',
        color: 'var(--tinta-di-aksen)',
      }}
      aria-hidden="true"
    >
      {n}
    </span>
  );
}

function FrequencyBadge({ label, once }: { label: string; once?: boolean }) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-medium shrink-0"
      style={
        once
          ? { background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }
          : { background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }
      }
    >
      {label}
    </span>
  );
}

function InlineCode({ children }: { children: ReactNode }) {
  return (
    <code
      className="mono rounded-[6px] px-1.5 py-0.5 text-[12.5px] font-medium"
      style={{ background: 'var(--permukaan-halus)', color: 'var(--tinta)' }}
    >
      {children}
    </code>
  );
}

function NumberedPoint({ n, title, detail }: { n: number; title: string; detail: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span
        className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11.5px] font-semibold angka-tabular"
        style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
        aria-hidden="true"
      >
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold leading-snug" style={{ color: 'var(--tinta)' }}>
          {title}
        </p>
        <div className="mt-0.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
          {detail}
        </div>
      </div>
    </li>
  );
}

const FAQ_ITEMS: Array<{ q: string; a: ReactNode }> = [
  {
    q: 'Muncul peringatan “Google belum memverifikasi aplikasi ini” saat menghubungkan Drive',
    a: (
      <>
        <p>
          Ini wajar dan aman. SIKAP hanya meminta izin menyimpan foto CKP ke folder Anda sendiri di Google Drive.
          Ikuti dua klik berikut:
        </p>
        <VisualPeringatanGoogle />
      </>
    ),
  },
  {
    q: 'Foto bukti dukung saya disimpan di mana?',
    a: (
      <p>
        Semua foto tersimpan di Google Drive pribadi Anda sendiri, di dalam folder{' '}
        <InlineCode>CKP SIKAP</InlineCode>. SIKAP hanya mencatat link-nya agar penilai bisa membuka bukti dukung Anda.
      </p>
    ),
  },
  {
    q: 'Bagaimana kalau pengisian KipApp berhenti di tengah jalan?',
    a: (
      <p>
        Jangan khawatir, kegiatan yang sudah tersimpan tidak akan dobel. Lengkapi baris yang sedang terbuka di KipApp,
        lalu klik <strong>Sudah disimpan · lanjut</strong> di panel SIKAP Extension.
      </p>
    ),
  },
  {
    q: 'Bagaimana cara memperbarui SIKAP Extension ke versi terbaru?',
    a: (
      <p>
        Klik tombol <strong>Unduh SIKAP Extension</strong> di halaman ini, ekstrak file ZIP-nya ke folder{' '}
        <InlineCode>ckp-companion</InlineCode> yang lama (timpa isinya), lalu klik <strong>Muat ulang extension</strong>{' '}
        di panel extension.
      </p>
    ),
  },
];

export default function IntegrasiClient({
  initialTokens,
  initialError,
}: {
  initialTokens: IntegrationTokenRow[];
  initialError: string;
}) {
  const [tokens, setTokens] = useState<IntegrationTokenRow[]>(initialTokens);
  const [error, setError] = useState(initialError);
  const [loadingList, setLoadingList] = useState(false);

  const [copiedExtensionsUrl, setCopiedExtensionsUrl] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<IntegrationTokenRow | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Opsi lanjutan (tertutup default agar halaman tetap tenang)
  const [tokenName, setTokenName] = useState('Chrome kantor');
  const [createdToken, setCreatedToken] = useState('');
  const [creatingToken, setCreatingToken] = useState(false);

  const activeTokens = tokens.filter((t) => !t.revoked_at);
  const revokedTokens = tokens.filter((t) => t.revoked_at);

  const salinTeks = async (teks: string, pesan: string) => {
    try {
      await navigator.clipboard.writeText(teks);
      toast.success(pesan);
      return true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = teks;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
        toast.success(pesan);
        return true;
      } catch {
        toast.error('Gagal menyalin. Silakan salin secara manual.');
        return false;
      }
    }
  };

  const handleCopyExtensionsUrl = async () => {
    const ok = await salinTeks('chrome://extensions', 'Alamat chrome://extensions disalin. Tinggal tempel (Ctrl+V) di Chrome.');
    if (ok) {
      setCopiedExtensionsUrl(true);
      setTimeout(() => setCopiedExtensionsUrl(false), 2200);
    }
  };

  const muatUlang = async () => {
    setLoadingList(true);
    try {
      const res = await listIntegrationTokensAction();
      if (!res.success) {
        setError(res.error || 'Gagal memuat daftar perangkat.');
        return;
      }
      setError('');
      setTokens(res.tokens || []);
    } finally {
      setLoadingList(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const res = await revokeIntegrationTokenAction(revokeTarget.id);
      if (!res.success) {
        toast.error(res.error || 'Gagal memutuskan akses perangkat.');
        return;
      }
      toast.success(`Akses “${revokeTarget.name}” berhasil diputuskan.`);
      setRevokeTarget(null);
      await muatUlang();
    } finally {
      setRevoking(false);
    }
  };

  const handleCreateManualToken = async () => {
    setCreatingToken(true);
    setCreatedToken('');
    try {
      const res = await createIntegrationTokenAction(tokenName);
      if (!res.success || !res.token) {
        toast.error(res.error || 'Gagal membuat token manual.');
        return;
      }
      setCreatedToken(res.token);
      toast.success('Token dibuat. Salin sekarang karena tidak ditampilkan lagi.');
      await muatUlang();
    } finally {
      setCreatingToken(false);
    }
  };

  return (
    <>
      <Header />
      <div className="page-enter mx-auto w-full max-w-[960px] space-y-8 px-5 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* ── 1. Ringkasan Singkat & 3 Langkah Utama ── */}
        <section className="permukaan p-6 sm:p-8">
          <div className="max-w-2xl">
            <h2
              className="text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] sm:text-[28px]"
              style={{ color: 'var(--tinta)' }}
            >
              Isi CKP ke KipApp otomatis, tanpa mengetik ulang.
            </h2>
            <p
              className="mt-3 text-[14.5px] leading-relaxed"
              style={{ color: 'var(--sekunder)' }}
            >
              Susun CKP di SIKAP dari foto bukti dukung Anda, lalu biarkan SIKAP Extension menyalin
              kegiatannya ke KipApp dalam satu klik. Cukup ikuti tiga langkah berikut.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                href="/pegawai/buat-ckp"
                className={buttonVariants({ variant: 'default', size: 'lg' })}
              >
                <FilePlus2 size={16} aria-hidden="true" />
                <span>Buka Buat CKP</span>
              </Link>
              <a
                href={EXTENSION_ZIP_PATH}
                download={`SIKAP-Extension-${EXTENSION_VERSION}.zip`}
                className={buttonVariants({ variant: 'outline', size: 'lg' })}
              >
                <Download size={16} aria-hidden="true" />
                <span>Unduh SIKAP Extension</span>
              </a>
            </div>
          </div>

          {/* 3 langkah ringkas sekaligus tautan lompat */}
          <ol
            className="mt-7 grid gap-2.5 rounded-[14px] p-2.5 sm:grid-cols-3"
            style={{ background: 'var(--permukaan-halus)' }}
          >
            {[
              {
                href: '#langkah-1',
                n: 1,
                icon: FilePlus2,
                title: 'Susun CKP di SIKAP',
                meta: 'Tiap bulan',
              },
              {
                href: '#langkah-2',
                n: 2,
                icon: Puzzle,
                title: 'Pasang Extension di Chrome',
                meta: 'Cukup sekali',
              },
              {
                href: '#langkah-3',
                n: 3,
                icon: Send,
                title: 'Isi KipApp otomatis',
                meta: 'Tiap bulan',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="flex items-center gap-3 rounded-[10px] border border-[var(--garis)] bg-[var(--permukaan)] px-3.5 py-3 transition-[border-color,background-color] duration-150 hover:border-[var(--garis-kuat)]"
                  >
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-[9px]"
                      style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
                      aria-hidden="true"
                    >
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-snug" style={{ color: 'var(--tinta)' }}>
                        {item.n}. {item.title}
                      </p>
                      <p className="text-[12px]" style={{ color: 'var(--sekunder)' }}>
                        {item.meta}
                      </p>
                    </div>
                  </a>
                </li>
              );
            })}
          </ol>

          <p
            className="mt-4 flex items-center gap-2 text-[12.5px]"
            style={{ color: 'var(--sekunder)' }}
          >
            <ShieldCheck size={15} className="shrink-0" style={{ color: 'var(--aksen-tinta)' }} aria-hidden="true" />
            <span>Foto bukti dukung tetap tersimpan aman di Google Drive pribadi Anda sendiri.</span>
          </p>
        </section>

        {/* ── 2. Langkah 1: Buat CKP di SIKAP ── */}
        <section id="langkah-1" className="permukaan scroll-mt-24 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <StepNumber n={1} />
              <div>
                <h3 className="text-[18px] font-semibold leading-snug" style={{ color: 'var(--tinta)' }}>
                  Susun dan submit CKP di SIKAP
                </h3>
                <p className="mt-1 text-[13.5px]" style={{ color: 'var(--sekunder)' }}>
                  Kumpulkan foto atau PDF bukti dukung, lalu unggah langsung lewat menu Buat CKP.
                </p>
              </div>
            </div>
            <FrequencyBadge label="Dilakukan tiap bulan" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center">
            <div className="space-y-5">
              <ol className="space-y-4">
                <NumberedPoint
                  n={1}
                  title="Beri nama file dengan tanggal dan nama kegiatan"
                  detail="Lihat contoh di samping agar SIKAP bisa langsung mengisi tanggal dan kegiatan Anda otomatis."
                />
                <NumberedPoint
                  n={2}
                  title="Buka menu Buat CKP lalu hubungkan Google Drive"
                  detail="Masuk memakai akun Google pribadi Anda agar foto tersimpan di Drive Anda sendiri."
                />
                <NumberedPoint
                  n={3}
                  title="Unggah foto bukti dukung"
                  detail="Bisa pilih beberapa foto sekaligus, satu folder, atau file ZIP."
                />
                <NumberedPoint
                  n={4}
                  title="Periksa daftar kegiatan lalu klik Submit"
                  detail="Pastikan tanggal, kegiatan, dan Rencana Kinerja sudah benar, lalu kirim ke SIKAP."
                />
              </ol>

              <div>
                <Link
                  href="/pegawai/buat-ckp"
                  className={buttonVariants({ variant: 'default', size: 'default' })}
                >
                  <FilePlus2 size={15} aria-hidden="true" />
                  <span>Buka Buat CKP</span>
                </Link>
              </div>
            </div>

            <div
              className="rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualNamaFile />
            </div>
          </div>
        </section>

        {/* ── 3. Langkah 2: Pasang SIKAP Extension di Chrome ── */}
        <section id="langkah-2" className="permukaan scroll-mt-24 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <StepNumber n={2} />
              <div>
                <h3 className="text-[18px] font-semibold leading-snug" style={{ color: 'var(--tinta)' }}>
                  Pasang SIKAP Extension di Google Chrome
                </h3>
                <p className="mt-1 text-[13.5px]" style={{ color: 'var(--sekunder)' }}>
                  Alat bantu kecil di browser Chrome untuk memindahkan kegiatan CKP ke KipApp.
                </p>
              </div>
            </div>
            <FrequencyBadge label="Cukup 1 kali di laptop" once />
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {/* 2.1 Unduh & Ekstrak */}
            <div
              className="flex flex-col rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualEkstrakZip />
              <div className="mt-4 flex flex-1 flex-col">
                <p className="text-[14.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  A. Unduh, lalu ekstrak file ZIP
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
                  Klik tombol di bawah. Buka folder <strong>Downloads</strong>, <strong>klik kanan file ZIP</strong> hasil
                  unduhan, lalu pilih <strong>Extract All…</strong>. Simpan foldernya di <strong>Documents</strong> dan
                  jangan dihapus.
                </p>
                <div className="mt-4 pt-1 flex flex-wrap items-center gap-2.5">
                  <a
                    href={EXTENSION_ZIP_PATH}
                    download={`SIKAP-Extension-${EXTENSION_VERSION}.zip`}
                    className={buttonVariants({ variant: 'default', size: 'sm' })}
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Unduh SIKAP Extension</span>
                  </a>
                  <span className="text-[12px]" style={{ color: 'var(--redup)' }}>
                    Versi {EXTENSION_VERSION} (400 KB)
                  </span>
                </div>
              </div>
            </div>

            {/* 2.2 Buka chrome://extensions & Developer mode */}
            <div
              className="flex flex-col rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualDeveloperMode />
              <div className="mt-4 flex flex-1 flex-col">
                <p className="text-[14.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  B. Buka halaman Extensions &amp; nyalakan Developer mode
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
                  Klik tombol salin di bawah, buka tab baru di Chrome, klik kanan kotak alamat lalu pilih{' '}
                  <strong>Paste</strong> dan tekan <strong>Enter</strong>. Setelah halaman terbuka, geser tombol{' '}
                  <strong>Developer mode</strong> di pojok kanan atas sampai menyala.
                </p>
                <div className="mt-4 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyExtensionsUrl}
                    className="min-w-[162px]"
                  >
                    {copiedExtensionsUrl ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        <span>Alamat tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} aria-hidden="true" />
                        <span>Salin alamat Chrome</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* 2.3 Load unpacked */}
            <div
              className="flex flex-col rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualLoadUnpacked />
              <div className="mt-4">
                <p className="text-[14.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  C. Klik Load unpacked &amp; pilih folder
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
                  Klik tombol <strong>Load unpacked</strong> di pojok kiri atas, lalu pilih folder{' '}
                  <InlineCode>ckp-companion</InlineCode> hasil ekstrak tadi dan klik <strong>Select Folder</strong>.
                </p>
              </div>
            </div>

            {/* 2.4 Pin ikon */}
            <div
              className="flex flex-col rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualPinExtension />
              <div className="mt-4">
                <p className="text-[14.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  D. Sematkan ikon agar mudah ditemukan
                </p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
                  Klik <strong>ikon puzzle</strong> di pojok kanan atas Chrome, lalu klik <strong>ikon pin</strong> di
                  sebelah <strong>SIKAP Extension</strong> supaya ikonnya selalu terlihat di bar atas.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. Langkah 3: Isi KipApp Otomatis ── */}
        <section id="langkah-3" className="permukaan scroll-mt-24 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <StepNumber n={3} />
              <div>
                <h3 className="text-[18px] font-semibold leading-snug" style={{ color: 'var(--tinta)' }}>
                  Isi KipApp secara otomatis
                </h3>
                <p className="mt-1 text-[13.5px]" style={{ color: 'var(--sekunder)' }}>
                  Setelah CKP bulan ini disubmit di SIKAP, tinggal salin ke KipApp dalam sekali klik.
                </p>
              </div>
            </div>
            <FrequencyBadge label="Dilakukan tiap bulan" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
            <ol className="space-y-4">
              <NumberedPoint
                n={1}
                title="Hubungkan ke SIKAP (cukup pertama kali)"
                detail={
                  <>
                    Klik ikon <strong>SIKAP Extension</strong> di pojok kanan atas Chrome → klik{' '}
                    <strong>Hubungkan SIKAP</strong> → di tab yang terbuka, klik <strong>Setujui &amp; hubungkan</strong>.
                  </>
                }
              />
              <NumberedPoint
                n={2}
                title="Pilih bulan CKP & ambil kegiatan"
                detail={
                  <>
                    Pilih <strong>bulan CKP</strong> yang ingin dimasukkan, lalu klik <strong>Ambil kegiatan</strong>.
                  </>
                }
              />
              <NumberedPoint
                n={3}
                title="Buka halaman Pelaksanaan Kinerja di KipApp"
                detail={
                  <>
                    Masuk ke <InlineCode>kipapp.bps.go.id</InlineCode> lalu buka tabel{' '}
                    <strong>Pelaksanaan Kinerja</strong> di bulan yang sama.
                  </>
                }
              />
              <NumberedPoint
                n={4}
                title="Klik Isi & simpan semua kegiatan"
                detail="Biarkan tab KipApp tetap terbuka beberapa saat sampai seluruh baris selesai terisi otomatis."
              />
            </ol>

            <div
              className="rounded-[14px] p-4 sm:p-5"
              style={{ background: 'var(--permukaan-halus)' }}
            >
              <VisualIsiKipapp />
            </div>
          </div>
        </section>

        {/* ── 5. Pertanyaan yang Sering Ditanyakan ── */}
        <section id="faq" className="scroll-mt-24 space-y-3">
          <h3 className="text-[17px] font-semibold px-1" style={{ color: 'var(--tinta)' }}>
            Jika menemui kendala
          </h3>

          <div className="permukaan divide-y" style={{ borderColor: 'var(--garis)' }}>
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="group" style={{ borderColor: 'var(--garis)' }}>
                <summary
                  className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[14px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--aksen-cerah)] sm:px-6"
                  style={{ color: 'var(--tinta)' }}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={16}
                    className="shrink-0 transition-transform duration-150 group-open:rotate-180"
                    style={{ color: 'var(--redup)' }}
                    aria-hidden="true"
                  />
                </summary>
                <div
                  className="px-5 pb-5 text-[13.5px] leading-relaxed sm:px-6"
                  style={{ color: 'var(--sekunder)' }}
                >
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ── 6. Perangkat yang Terhubung ── */}
        <section id="hubungkan" className="permukaan scroll-mt-24 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-[10px]"
                style={{
                  background: activeTokens.length > 0 ? 'var(--ok-lembut)' : 'var(--permukaan-halus)',
                  color: activeTokens.length > 0 ? 'var(--ok-tinta)' : 'var(--sekunder)',
                }}
                aria-hidden="true"
              >
                {activeTokens.length > 0 ? <CheckCircle2 size={18} /> : <MonitorSmartphone size={18} />}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  Perangkat yang terhubung
                </h3>
                <p className="mt-0.5 text-[13px]" style={{ color: 'var(--sekunder)' }}>
                  {activeTokens.length > 0
                    ? `${activeTokens.length} perangkat aktif tersambung ke akun SIKAP Anda.`
                    : 'Belum ada perangkat. Sambungan muncul otomatis setelah Anda klik Hubungkan SIKAP di extension.'}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={muatUlang}
              disabled={loadingList}
            >
              <RefreshCw size={13} className={loadingList ? 'animate-spin' : ''} aria-hidden="true" />
              <span>Muat ulang</span>
            </Button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-[10px] px-4 py-3 text-[13px]"
              style={{ background: 'var(--bahaya-lembut)', color: 'var(--bahaya-tinta)' }}
            >
              {error}
            </div>
          )}

          {activeTokens.length > 0 && (
            <ul
              className="mt-4 divide-y rounded-[12px] px-4"
              style={{ background: 'var(--permukaan-halus)', borderColor: 'var(--garis)' }}
            >
              {activeTokens.map((token) => (
                <li
                  key={token.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                  style={{ borderColor: 'var(--garis)' }}
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium truncate" style={{ color: 'var(--tinta)' }}>
                      {token.name}
                    </p>
                    <p className="text-[12px]" style={{ color: 'var(--sekunder)' }}>
                      Terakhir dipakai: {formatTanggal(token.last_used_at)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRevokeTarget(token)}
                    style={{ color: 'var(--bahaya-tinta)' }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Putuskan akses</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div
            className="mt-4 space-y-3 border-t pt-3.5 text-[12.5px]"
            style={{ borderColor: 'var(--garis)', color: 'var(--redup)' }}
          >
            <p>Jika laptop dipakai bersama atau hilang, putuskan akses perangkat di sini.</p>

            <div className="space-y-2.5">
              {revokedTokens.length > 0 && (
                <details className="group">
                  <summary
                    className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium hover:underline"
                    style={{ color: 'var(--sekunder)' }}
                  >
                    <ChevronDown
                      size={13}
                      className="transition-transform duration-150 group-open:rotate-180"
                      aria-hidden="true"
                    />
                    <span>Riwayat diputuskan ({revokedTokens.length})</span>
                  </summary>
                  <div
                    className="mt-2 space-y-1.5 rounded-[10px] p-3 text-[12px]"
                    style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
                  >
                    {revokedTokens.map((token) => (
                      <div key={token.id} className="flex items-center justify-between gap-4">
                        <span className="truncate">{token.name}</span>
                        <span className="shrink-0" style={{ color: 'var(--redup)' }}>
                          {formatTanggal(token.revoked_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              )}

              <details className="group">
                <summary
                  className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium hover:underline"
                  style={{ color: 'var(--sekunder)' }}
                >
                  <KeyRound size={13} aria-hidden="true" />
                  <span>Opsi lanjutan: buat token manual</span>
                </summary>
                <div
                  className="mt-2.5 max-w-md rounded-[12px] p-4 space-y-3"
                  style={{ background: 'var(--permukaan-halus)' }}
                >
                  <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--sekunder)' }}>
                    Hanya diperlukan jika tombol otomatis Hubungkan SIKAP tidak bisa digunakan.
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value)}
                      maxLength={80}
                      placeholder="Nama perangkat"
                      aria-label="Nama perangkat untuk token manual"
                      autoComplete="off"
                      className="neu-field h-9 min-w-0 flex-1 px-3 text-[13px]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCreateManualToken}
                      disabled={creatingToken || !tokenName.trim()}
                      className="h-9"
                    >
                      {creatingToken ? 'Membuat…' : 'Buat token'}
                    </Button>
                  </div>

                  {createdToken && (
                    <div
                      className="rounded-[10px] p-3 space-y-2"
                      style={{ background: 'var(--peringatan-lembut)', color: 'var(--peringatan-tinta)' }}
                    >
                      <p className="text-[12px] font-semibold">
                        Salin token ini sekarang — tidak akan ditampilkan lagi.
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <code
                          className="mono min-w-0 flex-1 break-all rounded-[8px] px-2.5 py-1.5 text-[11.5px]"
                          style={{ background: 'var(--permukaan)', color: 'var(--tinta)' }}
                        >
                          {createdToken}
                        </code>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => salinTeks(createdToken, 'Token berhasil disalin.')}
                        >
                          <Copy size={13} aria-hidden="true" />
                          <span>Salin</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </details>
            </div>
          </div>
        </section>
      </div>

      {/* Dialog konfirmasi putuskan akses perangkat */}
      <Dialog
        open={revokeTarget !== null}
        onClose={() => {
          if (!revoking) setRevokeTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Putuskan akses perangkat?</DialogTitle>
            <DialogDescription>
              Perangkat <strong>{revokeTarget?.name}</strong> tidak akan bisa lagi mengambil data CKP dari akun Anda
              sampai dihubungkan ulang.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="py-1" />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevokeTarget(null)}
              disabled={revoking}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmRevoke}
              loading={revoking}
            >
              {revoking ? 'Memutuskan…' : 'Putuskan akses'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
