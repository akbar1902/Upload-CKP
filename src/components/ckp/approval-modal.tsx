"use client";

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { SikapIcon, type SikapIconName } from '@/components/ui/sikap-icon';
import type { ApprovalAction } from '@/types/database';

interface ApprovalModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (action: ApprovalAction, catatan: string) => Promise<void>;
  employeeName: string;
  period: string;
  defaultAction?: ApprovalAction;
}

export function ApprovalModal({
  open,
  onClose,
  onSubmit,
  employeeName,
  period,
  defaultAction = 'approved',
}: ApprovalModalProps) {
  const [action, setAction] = useState<ApprovalAction>(defaultAction);
  const [catatan, setCatatan] = useState('');
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => setAction(defaultAction));
    return () => cancelAnimationFrame(raf);
  }, [open, defaultAction]);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await onSubmit(action, catatan);
      setCatatan('');
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const actions: {
    value: ApprovalAction;
    label: string;
    icon: SikapIconName;
    bg: string;
    color: string;
    activeBorder: string;
  }[] = [
    {
      value: 'approved',
      label: 'Setujui',
      icon: 'check',
      bg: 'var(--ok-lembut)',
      color: 'var(--ok-tinta)',
      activeBorder: 'var(--ok)',
    },
    {
      value: 'rejected',
      label: 'Tolak',
      icon: 'error',
      bg: 'var(--bahaya-lembut)',
      color: 'var(--bahaya-tinta)',
      activeBorder: 'var(--bahaya)',
    },
    {
      value: 'revision_required',
      label: 'Minta revisi',
      icon: 'refresh',
      bg: 'var(--peringatan-lembut)',
      color: 'var(--peringatan-tinta)',
      activeBorder: 'var(--peringatan)',
    },
  ];

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Review CKP</DialogTitle>
          <DialogDescription>
            {employeeName} — {period}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div role="radiogroup" aria-label="Pilih tindakan">
            <label className="block text-[13px] font-medium mb-2.5" style={{ color: 'var(--tinta)' }}>
              Pilih tindakan
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {actions.map((a) => {
                const isActive = action === a.value;
                return (
                  <button
                    key={a.value}
                    type="button"
                    role="radio"
                    aria-checked={isActive}
                    onClick={() => setAction(a.value)}
                    className="flex flex-col items-center gap-1.5 py-3.5 px-3 rounded-[12px] transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
                    style={{
                      background: isActive ? a.bg : 'var(--permukaan-halus)',
                      color: isActive ? a.color : 'var(--sekunder)',
                      border: `1.5px solid ${isActive ? a.activeBorder : 'transparent'}`,
                    }}
                  >
                    <SikapIcon name={a.icon} size={20} />
                    <span className="text-[12.5px] font-medium">{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="approval-catatan" className="block text-[13px] font-medium mb-1.5" style={{ color: 'var(--tinta)' }}>
              Catatan {action !== 'approved' && <span style={{ color: 'var(--bahaya)' }}>*</span>}
            </label>
            <Textarea
              id="approval-catatan"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder={
                action === 'approved'
                  ? 'Catatan opsional…'
                  : action === 'rejected'
                    ? 'Jelaskan alasan penolakan…'
                    : 'Jelaskan bagian yang perlu diperbaiki…'
              }
              rows={4}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            loading={loading}
            disabled={action !== 'approved' && catatan.trim().length === 0}
            variant={action === 'approved' ? 'default' : action === 'rejected' ? 'destructive' : 'warning'}
          >
            {action === 'approved' ? 'Setujui CKP' : action === 'rejected' ? 'Tolak CKP' : 'Kirim permintaan revisi'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
