"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import type { UploadStatus } from '@/types/database';
import { getStatusLabel } from '@/lib/utils';

interface StatusFilterProps {
  selected: UploadStatus | 'all';
  onChange: (status: UploadStatus | 'all') => void;
  counts?: Record<string, number>;
}

const statuses: { value: UploadStatus | 'all' }[] = [
  { value: 'all' },
  { value: 'submitted' },
  { value: 'scored' },
  { value: 'approved' },
  { value: 'rejected' },
  { value: 'revision_required' },
  { value: 'draft' },
];

export function StatusFilter({ selected, onChange, counts }: StatusFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {statuses.map(({ value }) => {
        const isActive = selected === value;
        const count = value === 'all' ? undefined : counts?.[value];

        return (
          <button
            key={value}
            type="button"
            onClick={() => onChange(value)}
            aria-pressed={isActive}
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] text-[12.5px] font-medium transition-[background-color,border-color,color] duration-150 cursor-pointer",
              !isActive && "hover:bg-[var(--permukaan-halus)] hover:text-[var(--tinta)]"
            )}
            style={
              isActive
                ? {
                    background: 'var(--aksen-lembut)',
                    color: 'var(--aksen-tinta)',
                    border: '1px solid var(--aksen-batas)',
                  }
                : {
                    background: 'var(--permukaan)',
                    color: 'var(--sekunder)',
                    border: '1px solid var(--garis)',
                  }
            }
          >
            <span>{value === 'all' ? 'Semua' : getStatusLabel(value)}</span>
            {count !== undefined && (
              <span
                className="angka-tabular inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-medium"
                style={{
                  background: isActive ? 'var(--permukaan)' : 'var(--permukaan-halus)',
                  color: isActive ? 'var(--aksen-tinta)' : 'var(--redup)',
                }}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
