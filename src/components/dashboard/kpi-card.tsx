import React from 'react';
import { cn } from '@/lib/utils';
import { AnimatedNumber } from '@/components/ui/animated-number';

export interface KPICardProps {
  icon: React.ReactNode;
  value: string | number | React.ReactNode;
  label: string;
  sub?: string | React.ReactNode;
  /** @deprecated Dipertahankan untuk kompatibilitas pemanggil lama. */
  iconBg?: string;
  loading?: boolean;
  tone?: 'default' | 'attention';
  className?: string;
}

export function KPICard({
  icon,
  value,
  label,
  sub,
  loading,
  tone = 'default',
  className,
}: KPICardProps) {
  const isAttention = tone === 'attention';
  const iconColor = isAttention ? 'var(--perhatian)' : 'var(--tinta)';

  const calmIcon = React.isValidElement(icon)
    ? React.cloneElement(
        icon as React.ReactElement<{ style?: React.CSSProperties; className?: string; size?: number }>,
        { style: { color: iconColor }, className: isAttention ? '' : 'opacity-72', size: 22 }
      )
    : icon;

  const isNumeric = typeof value === 'number';
  const numericValue = typeof value === 'number' ? value : Number.NaN;

  return (
    <div
      className={cn(
        'kpi-card px-5 py-4 sm:px-5 sm:py-5 min-h-[96px] flex items-center gap-4 min-w-0 overflow-hidden',
        className
      )}
    >
      <div className="flex items-center justify-center flex-shrink-0" aria-hidden="true">
        {calmIcon}
      </div>

      <div className="min-w-0 flex-1">
        <p
          className="text-[13px] font-medium leading-snug truncate"
          style={{ color: 'var(--sekunder)' }}
          title={label}
        >
          {label}
        </p>

        {loading ? (
          <div className="skeleton h-7 w-20 rounded-[6px] mt-1.5" />
        ) : (
          <div
            className="angka-tabular font-bold tracking-[-0.025em] leading-tight mt-0.5 break-words"
            style={{ color: 'var(--tinta)', fontSize: 'clamp(22px, 2.2vw, 28px)' }}
          >
            {isNumeric && Number.isFinite(numericValue) ? (
              <AnimatedNumber value={numericValue} />
            ) : (
              value
            )}
          </div>
        )}

        {sub && (
          <p className="text-[12px] font-medium leading-snug mt-0.5 truncate" style={{ color: 'var(--aksen-tinta)' }}>
            {sub}
          </p>
        )}
      </div>
    </div>
  );
}
