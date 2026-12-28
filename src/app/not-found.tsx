import Link from 'next/link';
import { SikapIcon } from '@/components/ui/sikap-icon';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div
        className="w-full max-w-md rounded-[16px] p-8 text-center"
        style={{
          background: 'var(--permukaan)',
          border: '1px solid var(--garis)',
        }}
      >
        <div
          className="w-11 h-11 mx-auto mb-4 rounded-[12px] flex items-center justify-center"
          style={{ background: 'var(--aksen-lembut)', color: 'var(--aksen-tinta)' }}
          aria-hidden="true"
        >
          <SikapIcon name="compass" size={20} />
        </div>

        <p className="angka-tabular text-[32px] font-semibold leading-none mb-2 tracking-[-0.02em]" style={{ color: 'var(--aksen-tinta)' }}>
          404
        </p>
        <h1 className="text-[17px] font-semibold mb-1.5" style={{ color: 'var(--tinta)' }}>
          Halaman tidak ditemukan
        </h1>
        <p className="text-[13.5px] mb-6 leading-relaxed" style={{ color: 'var(--sekunder)' }}>
          Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.
        </p>

        <Link href="/" className="btn-primary inline-flex">
          <SikapIcon name="arrowLeft" size={15} />
          <span>Kembali ke beranda</span>
        </Link>
      </div>
    </div>
  );
}
