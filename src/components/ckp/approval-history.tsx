"use client";

import React from 'react';
import { formatDateTime, getApprovalActionLabel, getApprovalActionColor } from '@/lib/utils';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';
import type { Approval } from '@/types/database';

interface ApprovalHistoryProps {
  approvals: Approval[];
}

const ACTION_ICONS: Record<string, SikapIconName> = {
  approved: 'check',
  rejected: 'error',
  revision_required: 'refresh',
  reopened: 'unlock',
};

export function ApprovalHistory({ approvals }: ApprovalHistoryProps) {
  if (approvals.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-1.5 rounded-[12px] px-6 py-9 text-center"
        style={{ background: 'var(--permukaan-halus)' }}
      >
        <SikapIcon name="history" size={18} style={{ color: 'var(--redup)' }} />
        <p className="text-[13.5px] font-medium" style={{ color: 'var(--tinta)' }}>
          Belum ada riwayat review
        </p>
        <p className="text-[12px]" style={{ color: 'var(--redup)' }}>
          Riwayat muncul setelah ada tindakan persetujuan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {approvals.map((approval, index) => {
        const iconName = ACTION_ICONS[approval.action] || 'check';
        const isLast = index === approvals.length - 1;

        return (
          <div key={approval.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`w-7 h-7 rounded-[8px] flex items-center justify-center ${getApprovalActionColor(approval.action)}`}
                style={{ background: 'var(--permukaan-halus)' }}
              >
                <SikapIcon name={iconName} size={14} />
              </div>
              {!isLast && (
                <div className="w-px flex-1 min-h-[20px] my-1" style={{ background: 'var(--garis)' }} />
              )}
            </div>

            <div className="pb-4 min-w-0 flex-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className={`text-[13.5px] font-medium ${getApprovalActionColor(approval.action)}`}>
                  {getApprovalActionLabel(approval.action)}
                </span>
                <span className="angka-tabular text-[12px]" style={{ color: 'var(--redup)' }}>
                  {formatDateTime(approval.created_at)}
                </span>
              </div>
              {approval.reviewer && (
                <p className="text-[12px] mt-0.5" style={{ color: 'var(--sekunder)' }}>
                  oleh {approval.reviewer.full_name}
                </p>
              )}
              {approval.catatan && (
                <p
                  className="text-[13px] mt-2 p-3 rounded-[10px]"
                  style={{ color: 'var(--tinta)', background: 'var(--permukaan-halus)' }}
                >
                  {approval.catatan}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
