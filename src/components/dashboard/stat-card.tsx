"use client";

import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  color: 'blue' | 'emerald' | 'amber' | 'red' | 'purple' | 'slate';
  trend?: {
    value: number;
    label: string;
  };
  loading?: boolean;
}

const colorMap = {
  blue:    { bg: 'var(--permukaan-halus)', text: 'var(--tinta)' },
  emerald: { bg: 'var(--ok-lembut)', text: 'var(--ok-tinta)' },
  amber:   { bg: 'var(--peringatan-lembut)', text: 'var(--peringatan-tinta)' },
  red:     { bg: 'var(--bahaya-lembut)', text: 'var(--bahaya-tinta)' },
  purple:  { bg: 'var(--permukaan-halus)', text: 'var(--tinta)' },
  slate:   { bg: 'var(--permukaan-halus)', text: 'var(--sekunder)' },
};

export function StatCard({ title, value, subtitle, icon: Icon, color, trend, loading }: StatCardProps) {
  const colors = colorMap[color] ?? colorMap.blue;

  return (
    <div className="kpi-card p-4 sm:p-5 min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2 flex-1 min-w-0">
          <p className="text-[13px] font-medium leading-snug" style={{ color: 'var(--sekunder)' }}>
            {title}
          </p>
          {loading ? (
            <div className="skeleton h-8 w-20 rounded-[8px]" />
          ) : (
            <p
              className="angka-tabular font-semibold tracking-[-0.025em] leading-none break-words"
              style={{ color: 'var(--tinta)', fontSize: 'clamp(22px, 2.4vw, 28px)' }}
            >
              {value}
            </p>
          )}
          {subtitle && (
            <p className="text-[12.5px] leading-snug" style={{ color: 'var(--redup)' }}>
              {subtitle}
            </p>
          )}
          {trend && !loading && (
            <div className="flex items-center gap-1.5">
              {trend.value >= 0 ? (
                <TrendingUp className="h-3 w-3" style={{ color: 'var(--ok-tinta)' }} />
              ) : (
                <TrendingDown className="h-3 w-3" style={{ color: 'var(--bahaya-tinta)' }} />
              )}
              <span
                className="angka-tabular text-[12px] font-medium"
                style={{ color: trend.value >= 0 ? 'var(--ok-tinta)' : 'var(--bahaya-tinta)' }}
              >
                {trend.value >= 0 ? '+' : ''}
                {trend.value}%
              </span>
              <span className="text-[12px]" style={{ color: 'var(--redup)' }}>
                {trend.label}
              </span>
            </div>
          )}
        </div>
        <div
          className="w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0"
          style={{ background: colors.bg }}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" style={{ color: colors.text }} />
        </div>
      </div>
    </div>
  );
}
