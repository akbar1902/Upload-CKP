import type { ReactNode } from 'react';
import {
  ArrowDown,
  Check,
  CheckCircle2,
  Folder,
  FolderArchive,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  MousePointerClick,
  Pin,
  Puzzle,
  Send,
  ShieldAlert,
} from 'lucide-react';

/**
 * Ilustrasi visual panduan Automate CKP.
 *
 * Dibangun dengan HTML/CSS bertoken SIKAP agar tetap tajam di layar retina,
 * otomatis mengikuti mode terang/gelap, dan fokus menyorot tombol/bagian yang
 * paling sering membuat pegawai senior atau pengguna baru ragu.
 */

function MiniBrowserFrame({
  url,
  highlightUrl,
  rightToolbar,
  children,
}: {
  url: string;
  highlightUrl?: boolean;
  rightToolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="w-full overflow-hidden rounded-[12px]"
      style={{
        background: 'var(--permukaan)',
        border: '1px solid var(--garis-kuat)',
      }}
      aria-hidden="true"
    >
      <div
        className="flex items-center gap-2 px-3 py-2"
        style={{
          background: 'var(--permukaan-halus)',
          borderBottom: '1px solid var(--garis)',
        }}
      >
        <div className="flex items-center gap-1 shrink-0">
          <span className="size-2 rounded-full" style={{ background: 'var(--garis-input)' }} />
          <span className="size-2 rounded-full" style={{ background: 'var(--garis-input)' }} />
          <span className="size-2 rounded-full" style={{ background: 'var(--garis-input)' }} />
        </div>
        <div
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-[10.5px] font-medium"
          style={{
            background: highlightUrl ? 'var(--aksen-lembut)' : 'var(--permukaan)',
            color: highlightUrl ? 'var(--aksen-tinta)' : 'var(--sekunder)',
            border: highlightUrl ? '1.5px solid var(--aksen)' : '1px solid var(--garis)',
          }}
        >
          <Lock size={9} className="shrink-0 opacity-75" />
          <span className="truncate mono">{url}</span>
        </div>
        {rightToolbar}
      </div>
      {children}
    </div>
  );
}

/**
 * Langkah 1: Ilustrasi cara menamai foto bukti dukung agar tanggal & kegiatan terbaca otomatis.
 */
export function VisualNamaFile() {
  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi penamaan file bukti dukung: 21 Oktober garis bawah Pelayanan PST titik jpg langsung terbaca otomatis menjadi tanggal dan kegiatan di tabel CKP."
    >
      <div className="space-y-3" aria-hidden="true">
        <div
          className="rounded-[12px] p-3.5"
          style={{
            background: 'var(--permukaan)',
            border: '1px solid var(--garis-kuat)',
          }}
        >
          <div className="flex items-center gap-2 text-[11.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
            <ImageIcon size={14} style={{ color: 'var(--aksen-tinta)' }} />
            <span>Contoh nama file foto atau PDF</span>
          </div>

          <div
            className="mt-2.5 flex flex-wrap items-center gap-1 rounded-[10px] px-3 py-2.5 text-[12.5px] font-medium"
            style={{ background: 'var(--permukaan-halus)' }}
          >
            <span
              className="rounded-[6px] px-2 py-0.5 font-semibold"
              style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
            >
              21 Oktober
            </span>
            <span className="px-0.5 font-bold" style={{ color: 'var(--tinta)' }}>
              _
            </span>
            <span
              className="rounded-[6px] px-2 py-0.5 font-semibold"
              style={{ background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }}
            >
              Melakukan pelayanan PST
            </span>
            <span className="mono text-[11.5px]" style={{ color: 'var(--redup)' }}>
              .jpg
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--aksen-tinta)' }}>
              <span className="size-2 rounded-full" style={{ background: 'var(--aksen)' }} />
              Tanggal kegiatan
            </span>
            <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ok-tinta)' }}>
              <span className="size-2 rounded-full" style={{ background: 'var(--ok)' }} />
              Nama kegiatan
            </span>
          </div>
        </div>

        <div className="flex justify-center">
          <span
            className="grid size-7 place-items-center rounded-full"
            style={{
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              color: 'var(--aksen-tinta)',
            }}
          >
            <ArrowDown size={14} />
          </span>
        </div>

        <div
          className="rounded-[12px] p-3.5"
          style={{
            background: 'var(--permukaan)',
            border: '1px solid var(--garis-kuat)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium" style={{ color: 'var(--sekunder)' }}>
              Hasil otomatis di Buat CKP
            </span>
            <span className="badge-pill badge-approved !text-[11px] !py-0.5 !px-2">
              <Check size={11} /> Terisi otomatis
            </span>
          </div>

          <div
            className="mt-2.5 flex items-center gap-3 rounded-[10px] px-3 py-2.5"
            style={{ background: 'var(--permukaan-halus)' }}
          >
            <div
              className="rounded-[8px] px-2.5 py-1.5 text-center shrink-0 angka-tabular"
              style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
            >
              <div className="text-[13px] font-semibold leading-none" style={{ color: 'var(--tinta)' }}>
                21
              </div>
              <div className="text-[10px] font-medium mt-0.5" style={{ color: 'var(--aksen-tinta)' }}>
                Okt
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>
                Melakukan pelayanan PST
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--sekunder)' }}>
                Link foto Google Drive terpasang
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Langkah 2.1: Ilustrasi klik kanan file ZIP → Extract All.
 */
export function VisualEkstrakZip() {
  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi File Explorer: klik kanan file SIKAP-Extension.zip lalu pilih Extract All."
    >
      <div
        className="w-full overflow-hidden rounded-[12px]"
        style={{ background: 'var(--permukaan)', border: '1px solid var(--garis-kuat)' }}
        aria-hidden="true"
      >
        <div
          className="flex items-center justify-between px-3 py-2 text-[10.5px] font-medium"
          style={{ background: 'var(--permukaan-halus)', borderBottom: '1px solid var(--garis)', color: 'var(--sekunder)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Folder size={12} style={{ color: 'var(--aksen-tinta)' }} />
            Downloads
          </span>
          <span style={{ color: 'var(--redup)' }}>File Explorer</span>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div
            className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2"
            style={{ background: 'var(--aksen-lembut)', border: '1px solid var(--aksen-batas)' }}
          >
            <FolderArchive size={16} className="shrink-0" style={{ color: 'var(--aksen-tinta)' }} />
            <span className="text-[11.5px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>
              SIKAP-Extension.zip
            </span>
            <span
              className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0"
              style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            >
              Klik kanan
            </span>
          </div>

          <div
            className="ml-6 rounded-[10px] p-1.5 space-y-0.5"
            style={{
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              boxShadow: 'var(--bayang-pil)',
            }}
          >
            <div className="px-2.5 py-1 text-[10.5px]" style={{ color: 'var(--redup)' }}>
              Open
            </div>
            <div
              className="flex items-center justify-between rounded-[7px] px-2.5 py-1.5 text-[11.5px] font-semibold"
              style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            >
              <span>Extract All…</span>
              <MousePointerClick size={13} />
            </div>
            <div className="px-2.5 py-1 text-[10.5px]" style={{ color: 'var(--redup)' }}>
              Copy
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Langkah 2.2: Ilustrasi membuka chrome://extensions & menyalakan Developer mode di pojok kanan atas.
 */
export function VisualDeveloperMode() {
  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi Google Chrome di alamat chrome://extensions dengan sakelar Developer mode di pojok kanan atas digeser aktif."
    >
      <MiniBrowserFrame url="chrome://extensions" highlightUrl>
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Puzzle size={14} style={{ color: 'var(--sekunder)' }} />
              <span className="text-[12px] font-semibold" style={{ color: 'var(--tinta)' }}>
                Extensions
              </span>
            </div>

            <div
              className="flex items-center gap-2 rounded-full px-2.5 py-1"
              style={{
                background: 'var(--aksen-lembut)',
                border: '1.5px solid var(--aksen)',
              }}
            >
              <span className="text-[10.5px] font-semibold" style={{ color: 'var(--aksen-tinta)' }}>
                Developer mode
              </span>
              <span
                className="relative inline-flex h-4 w-7 items-center rounded-full p-0.5"
                style={{ background: 'var(--aksen)' }}
              >
                <span
                  className="ml-auto size-3 rounded-full"
                  style={{ background: 'var(--tinta-di-aksen)' }}
                />
              </span>
            </div>
          </div>

          <div
            className="flex items-center justify-between rounded-[9px] px-3 py-2 text-[11px]"
            style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
          >
            <span>Geser tombol di pojok kanan atas sampai menyala</span>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0"
              style={{ background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }}
            >
              ON
            </span>
          </div>
        </div>
      </MiniBrowserFrame>
    </div>
  );
}

/**
 * Langkah 2.3: Ilustrasi klik Load unpacked & pilih folder ckp-companion.
 */
export function VisualLoadUnpacked() {
  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi halaman Chrome Extensions: klik tombol Load unpacked di kiri atas lalu pilih folder ckp-companion."
    >
      <MiniBrowserFrame url="chrome://extensions">
        <div className="p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold"
              style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            >
              <span>Load unpacked</span>
              <MousePointerClick size={12} />
            </span>
            <span
              className="rounded-[8px] px-2 py-1 text-[10.5px]"
              style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
            >
              Pack extension
            </span>
            <span
              className="rounded-[8px] px-2 py-1 text-[10.5px]"
              style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
            >
              Update
            </span>
          </div>

          <div
            className="rounded-[10px] p-2.5"
            style={{ background: 'var(--permukaan-halus)' }}
          >
            <p className="text-[10px] font-medium mb-1.5" style={{ color: 'var(--redup)' }}>
              Pilih folder hasil ekstrak:
            </p>
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex min-w-0 flex-1 items-center gap-2 rounded-[8px] px-2.5 py-1.5"
                style={{ background: 'var(--permukaan)', border: '1.5px solid var(--aksen)' }}
              >
                <FolderOpen size={14} className="shrink-0" style={{ color: 'var(--aksen-tinta)' }} />
                <span className="text-[11.5px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>
                  ckp-companion
                </span>
              </div>
              <span
                className="rounded-[8px] px-2.5 py-1.5 text-[10.5px] font-semibold shrink-0"
                style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
              >
                Select Folder
              </span>
            </div>
          </div>
        </div>
      </MiniBrowserFrame>
    </div>
  );
}

/**
 * Langkah 2.4: Ilustrasi klik ikon puzzle di pojok kanan atas Chrome → klik pin di samping SIKAP Extension.
 */
export function VisualPinExtension() {
  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi pojok kanan atas Chrome: klik ikon puzzle lalu klik ikon pin di samping SIKAP Extension."
    >
      <MiniBrowserFrame
        url="kipapp.bps.go.id"
        rightToolbar={
          <div className="flex items-center gap-1 shrink-0">
            <span
              className="grid size-6 place-items-center rounded-[7px]"
              style={{
                background: 'var(--aksen)',
                color: 'var(--tinta-di-aksen)',
              }}
            >
              <Puzzle size={12} />
            </span>
          </div>
        }
      >
        <div className="p-3.5">
          <div
            className="ml-auto w-full max-w-[230px] rounded-[10px] p-2.5"
            style={{
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              boxShadow: 'var(--bayang-pil)',
            }}
          >
            <p className="text-[10.5px] font-medium mb-2" style={{ color: 'var(--redup)' }}>
              Extensions
            </p>
            <div
              className="flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2"
              style={{ background: 'var(--aksen-lembut)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="grid size-5 shrink-0 place-items-center rounded-[5px] text-[10px] font-bold"
                  style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
                >
                  S
                </span>
                <span className="text-[11.5px] font-semibold truncate" style={{ color: 'var(--tinta)' }}>
                  SIKAP Extension
                </span>
              </div>
              <span
                className="grid size-6 shrink-0 place-items-center rounded-[6px]"
                style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
              >
                <Pin size={12} />
              </span>
            </div>
            <p className="mt-2 text-[10px] text-right font-medium" style={{ color: 'var(--aksen-tinta)' }}>
              Klik ikon pin agar selalu terlihat
            </p>
          </div>
        </div>
      </MiniBrowserFrame>
    </div>
  );
}

/**
 * Langkah 3: Ilustrasi membuka KipApp lalu klik satu tombol di panel SIKAP Extension.
 */
export function VisualIsiKipapp() {
  const rows = [
    { tgl: '04 Nov', judul: 'Pengolahan data survei bulanan' },
    { tgl: '12 Nov', judul: 'Rapat koordinasi tim kerja' },
    { tgl: '19 Nov', judul: 'Pelayanan data statistik PST' },
  ];

  return (
    <div
      className="w-full"
      role="img"
      aria-label="Ilustrasi halaman KipApp Pelaksanaan Kinerja berdampingan dengan panel SIKAP Extension dengan tombol Isi dan simpan semua kegiatan."
    >
      <MiniBrowserFrame
        url="kipapp.bps.go.id"
        rightToolbar={
          <span
            className="grid size-6 shrink-0 place-items-center rounded-[6px] text-[10px] font-bold"
            style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
          >
            S
          </span>
        }
      >
        <div className="grid gap-3 p-3.5 sm:grid-cols-[minmax(0,1fr)_172px]">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] font-semibold" style={{ color: 'var(--tinta)' }}>
              Pelaksanaan Kinerja
            </p>
            <div className="space-y-1.5">
              {rows.map((row) => (
                <div
                  key={row.tgl}
                  className="flex items-center gap-2 rounded-[8px] px-2.5 py-1.5"
                  style={{ background: 'var(--permukaan-halus)' }}
                >
                  <CheckCircle2 size={12} className="shrink-0" style={{ color: 'var(--ok-tinta)' }} />
                  <span className="text-[10px] font-medium shrink-0 angka-tabular" style={{ color: 'var(--redup)' }}>
                    {row.tgl}
                  </span>
                  <span className="text-[10.5px] truncate" style={{ color: 'var(--tinta)' }}>
                    {row.judul}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="rounded-[10px] p-2.5 flex flex-col justify-between gap-2.5"
            style={{
              background: 'var(--permukaan)',
              border: '1px solid var(--garis-kuat)',
              boxShadow: 'var(--bayang-pil)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10.5px] font-semibold" style={{ color: 'var(--tinta)' }}>
                  SIKAP Extension
                </span>
                <span
                  className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold"
                  style={{ background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }}
                >
                  Terhubung
                </span>
              </div>
              <div
                className="mt-2 rounded-[7px] px-2 py-1 text-[10px] font-medium"
                style={{ background: 'var(--permukaan-halus)', color: 'var(--sekunder)' }}
              >
                CKP November · 12 kegiatan
              </div>
            </div>

            <div
              className="flex items-center justify-center gap-1.5 rounded-[8px] px-2 py-2 text-center text-[10.5px] font-semibold"
              style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            >
              <Send size={11} />
              <span>Isi &amp; simpan semua</span>
            </div>
          </div>
        </div>
      </MiniBrowserFrame>
    </div>
  );
}

/**
 * FAQ #1: Ilustrasi 2 klik aman saat muncul peringatan Google Drive.
 */
export function VisualPeringatanGoogle() {
  return (
    <div
      className="mt-3 rounded-[12px] p-3.5"
      style={{ background: 'var(--permukaan-halus)' }}
      role="img"
      aria-label="Ilustrasi layar peringatan Google: langkah 1 klik Lanjutan di kiri bawah, langkah 2 klik Buka SIKAP."
    >
      <div className="grid gap-2.5 sm:grid-cols-2" aria-hidden="true">
        <div
          className="rounded-[10px] p-3"
          style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--peringatan-tinta)' }}>
            <ShieldAlert size={13} />
            <span>1. Muncul layar peringatan</span>
          </div>
          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--sekunder)' }}>
            “Google belum memverifikasi aplikasi ini”
          </p>
          <div className="mt-2.5 flex items-center justify-between">
            <span
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-semibold underline underline-offset-2"
              style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
            >
              Lanjutan
              <MousePointerClick size={11} />
            </span>
            <span
              className="rounded-[6px] px-2 py-1 text-[10px]"
              style={{ background: 'var(--permukaan-halus)', color: 'var(--redup)' }}
            >
              Kembali
            </span>
          </div>
        </div>

        <div
          className="rounded-[10px] p-3"
          style={{ background: 'var(--permukaan)', border: '1px solid var(--garis)' }}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--ok-tinta)' }}>
            <CheckCircle2 size={13} />
            <span>2. Pilih tautan di bawahnya</span>
          </div>
          <p className="mt-1.5 text-[11px]" style={{ color: 'var(--sekunder)' }}>
            Akan muncul tautan baru di bagian paling bawah:
          </p>
          <div className="mt-2.5">
            <span
              className="inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-[11px] font-semibold"
              style={{ background: 'var(--aksen)', color: 'var(--tinta-di-aksen)' }}
            >
              Buka SIKAP
              <MousePointerClick size={11} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
