import Link from 'next/link';
import type { Route } from 'next';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';
import s from './status-hero.module.css';

export type HeroStatus = 'missing' | 'draft' | 'waiting' | 'scored' | 'done' | 'revision';

const STATUS_INFO: Record<HeroStatus, { chip: string; tail: string; icon: SikapIconName }> = {
  missing:  { chip: 'Belum diunggah', tail: 'belum diunggah', icon: 'upload' },
  draft:    { chip: 'Draft',          tail: 'masih draft',    icon: 'file' },
  waiting:  { chip: 'Menunggu review', tail: 'sedang dinilai', icon: 'clock' },
  scored:   { chip: 'Sudah dinilai',  tail: 'sudah dinilai',  icon: 'star' },
  done:     { chip: 'Disetujui',      tail: 'sudah disetujui', icon: 'check' },
  revision: { chip: 'Perlu revisi',   tail: 'perlu revisi',   icon: 'warning' },
};

export interface StatusHeroProps {
  greeting?: string;
  meta?: string;
  title: string;
  status: HeroStatus;
  description?: string;
  note?: string;
  cta?: { href: Route; label: string };
  loading?: boolean;
}

/**
 * Hero status CKP bulanan — bersih tipografis ala Tactile Studio,
 * menonjolkan status aktif dan 1 aksi langsung tanpa ilustrasi dekoratif.
 */
export function StatusHero({ greeting, meta, title, status, description, note, cta, loading }: StatusHeroProps) {
  const info = STATUS_INFO[status];
  const cleanDescription = description ? description.replace(/\s*·\s*/g, ' — ') : undefined;

  return (
    <section className={s.hero} data-status={status} aria-busy={loading || undefined}>
      <div className={s.body}>
        {loading ? (
          <div className={s.headlineSkeleton} aria-hidden="true">
            <span className="skeleton" />
            <span className="skeleton" />
          </div>
        ) : (
          <>
            <span className={s.statusChip}>
              <SikapIcon name={info.icon} size={13} />
              <span>{info.chip}</span>
            </span>

            <h2 className={s.headline}>
              {title}{' '}
              <span className={s.accentWord}>{info.tail}</span>
            </h2>

            {(greeting || meta || cleanDescription) && (
              <p className={s.meta}>
                {[greeting, meta, cleanDescription].filter(Boolean).join(' — ')}
              </p>
            )}

            {note && <p className={s.note}>{note}</p>}
          </>
        )}
      </div>

      {!loading && cta && (
        <div className={s.actions}>
          <Link href={cta.href} prefetch className="btn-primary">
            <span>{cta.label}</span>
            <SikapIcon name="arrowRight" size={15} />
          </Link>
        </div>
      )}
    </section>
  );
}
