import Link from 'next/link';
import { SikapIcon } from '@/components/ui/sikap-icon';

/**
 * Halaman fallback offline (dipakai next-pwa lewat `fallbacks`).
 *
 * Saat koneksi terputus dan permintaan dokumen gagal, service worker
 * menyajikan halaman ini alih-alih layar error bawaan browser.
 */
export default function OfflinePage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-[20px] p-8 text-center"
        style={{
          background: 'var(--permukaan)',
          border: '1px solid var(--garis)',
          boxShadow: 'var(--bayang-kartu)',
        }}
      >
        <div
          className="w-12 h-12 mx-auto mb-4 rounded-[12px] flex items-center justify-center"
          style={{ background: 'var(--peringatan-lembut)', color: 'var(--peringatan-tinta)' }}
        >
          <SikapIcon name="wifiOff" size={22} />
        </div>

        <h1 className="text-[18px] font-semibold tracking-[-0.02em] mb-2" style={{ color: 'var(--tinta)' }}>
          Koneksi terputus
        </h1>
        <p className="text-[13.5px] mb-6 leading-relaxed" style={{ color: 'var(--sekunder)' }}>
          Halaman ini membutuhkan koneksi internet. Periksa jaringan Anda, lalu coba lagi.
          Data yang sudah pernah dibuka umumnya masih bisa dilihat.
        </p>

        <div className="flex items-center justify-center gap-3">
          <Link href="/" className="btn-primary inline-flex">
            <SikapIcon name="refresh" size={15} />
            <span>Coba lagi</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
