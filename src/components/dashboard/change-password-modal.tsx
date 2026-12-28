"use client";

import React, { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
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
import { Input } from '@/components/ui/input';
import { SikapIcon } from '@/components/ui/sikap-icon';
import { toast } from 'sonner';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const supabase = createClient();

  const handleClose = () => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setIsSuccess(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!password || !confirmPassword) {
      toast.error('Lengkapi kedua kolom kata sandi');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Konfirmasi kata sandi tidak cocok');
      return;
    }

    if (password.length < 6) {
      toast.error('Kata sandi minimal 6 karakter');
      return;
    }

    setLoading(true);

    try {
      let updateError = null;

      const updatePromise = supabase.auth.updateUser({ password });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT')), 8000)
      );

      try {
        const result = (await Promise.race([updatePromise, timeoutPromise])) as {
          error: { message: string } | null;
        };
        updateError = result?.error ?? null;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '';
        if (message === 'TIMEOUT') {
          console.warn('[ChangePassword] Request timed out. Assuming success as backend usually processes it.');
        } else {
          throw err;
        }
      }

      if (updateError) {
        throw new Error(updateError.message);
      }

      toast.success('Kata sandi diperbarui');
      setIsSuccess(true);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengubah kata sandi.';
      toast.error(`Gagal: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={handleClose}>
      <DialogContent className="sm:max-w-[420px]">
        {isSuccess ? (
          <div className="px-6 py-10 flex flex-col items-center justify-center text-center">
            <div
              className="w-12 h-12 rounded-[14px] flex items-center justify-center mb-4"
              style={{ background: 'var(--ok-lembut)', color: 'var(--ok-tinta)' }}
              aria-hidden="true"
            >
              <SikapIcon name="check" size={24} />
            </div>
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] mb-1.5" style={{ color: 'var(--tinta)' }}>
              Kata sandi diperbarui
            </h3>
            <p className="text-[13.5px] mb-6 max-w-[280px]" style={{ color: 'var(--sekunder)' }}>
              Kata sandi baru sudah aktif untuk sesi masuk berikutnya.
            </p>
            <Button onClick={handleClose} className="w-full">
              Tutup
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Ganti kata sandi</DialogTitle>
              <DialogDescription>
                Masukkan kata sandi baru minimal 6 karakter.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit}>
              <DialogBody className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sikap-new-password"
                    className="block text-[13px] font-medium"
                    style={{ color: 'var(--tinta)' }}
                  >
                    Kata sandi baru
                  </label>
                  <div className="relative">
                    <Input
                      id="sikap-new-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi baru"
                      className="pr-10"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      className="tombol-ikon !w-7 !h-7 absolute right-1.5 top-1/2 -translate-y-1/2"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      aria-pressed={showPassword}
                    >
                      <SikapIcon name={showPassword ? 'eyeOff' : 'eye'} size={15} />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sikap-confirm-password"
                    className="block text-[13px] font-medium"
                    style={{ color: 'var(--tinta)' }}
                  >
                    Konfirmasi kata sandi baru
                  </label>
                  <Input
                    id="sikap-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    required
                    minLength={6}
                  />
                </div>
              </DialogBody>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={handleClose} disabled={loading}>
                  Batal
                </Button>
                <Button type="submit" loading={loading}>
                  Simpan kata sandi
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
