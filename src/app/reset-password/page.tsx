"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Logo } from '@/components/ui/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { SikapIcon } from '@/components/ui/sikap-icon';

type Status = 'checking' | 'invalid' | 'ready';

const MIN_PASSWORD_LENGTH = 6;

/**
 * Halaman "Reset Password" (dibuka dari tautan email Supabase).
 *
 * Alur:
 *  1. Browser client @supabase/ssr otomatis menukar `code`/token di URL
 *     menjadi session. Bila ada `code` dan `exchangeCodeForSession` tersedia,
 *     kita panggil eksplisit sebagai jaring pengaman.
 *  2. Tidak ada session valid → tautan kedaluwarsa/tidak valid.
 *  3. Ada session → form password baru + konfirmasi → updateUser({ password })
 *     → signOut → kembali ke /login.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const primaryColor = 'var(--primary)';

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const url = new URL(window.location.href);
        const hashParams = new URLSearchParams(
          url.hash.startsWith('#') ? url.hash.slice(1) : url.hash
        );

        // Link kedaluwarsa/ditolak biasanya membawa error_description.
        const errorDescription =
          url.searchParams.get('error_description') ||
          hashParams.get('error_description');
        if (errorDescription) {
          console.warn('[reset-password] Tautan bermasalah:', errorDescription);
        }

        const code = url.searchParams.get('code');
        if (code) {
          // @supabase/ssr biasanya menukar code otomatis saat deteksi URL.
          // Panggil eksplisit hanya bila method tersedia (jaring pengaman).
          const exchange = (
            supabase.auth as unknown as {
              exchangeCodeForSession?: (authCode: string) => Promise<unknown>;
            }
          ).exchangeCodeForSession;
          if (typeof exchange === 'function') {
            try {
              await exchange.call(supabase.auth, code);
            } catch (exchangeErr) {
              // Gagal di sini tidak selalu fatal (auto-detect bisa sudah
              // menukar code lebih dulu) — validasi tetap lewat getSession.
              console.warn('[reset-password] exchangeCodeForSession:', exchangeErr);
            }
          }

          // Bersihkan `code` dari address bar agar tidak ditukar ulang saat refresh.
          url.searchParams.delete('code');
          const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
          window.history.replaceState({}, '', cleanUrl);
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        setStatus(session ? 'ready' : 'invalid');
      } catch (err) {
        console.warn('[reset-password] Gagal memproses tautan:', err);
        if (mounted) setStatus('invalid');
      }
    };

    void init();

    // Fallback: bila client menyelesaikan deteksi URL belakangan,
    // event PASSWORD_RECOVERY/SIGNED_IN akan menandai session siap.
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        if (!mounted) return;
        if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) {
          setStatus('ready');
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak sama.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(
          updateError.message.toLowerCase().includes('different')
            ? 'Password baru harus berbeda dari password lama.'
            : 'Gagal menyimpan password baru. Tautan mungkin sudah kedaluwarsa — minta tautan baru.'
        );
        return;
      }

      toast.success('Password berhasil diubah. Silakan masuk dengan password baru Anda.');
      await supabase.auth.signOut();
      router.replace('/login');
    } catch (err) {
      console.warn('[reset-password] updateUser gagal:', err);
      setError('Terjadi kesalahan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 sm:p-8" style={{ background: 'var(--kanvas)' }}>
      <div
        className="w-full max-w-[440px] rounded-[20px] p-8 flex flex-col relative z-10"
        style={{
          background: 'var(--permukaan)',
          border: '1px solid var(--garis)',
          boxShadow: 'var(--bayang-modal)',
        }}
      >
          <div className="flex-1 flex flex-col justify-center">
            {status === 'checking' && (
              /* ── Memeriksa tautan ──────────────────── */
              <div className="flex flex-col items-center justify-center py-10 animate-fade-in text-center">
                <div className="w-16 h-16 rounded-full flex items-center justify-center mb-6 bg-[var(--primary-soft)]">
                  <div
                    className="animate-spin w-7 h-7 border-2 border-t-transparent rounded-full"
                    style={{ borderColor: 'var(--border)', borderTopColor: primaryColor }}
                  />
                </div>
                <h3 className="text-xl font-bold tracking-tight mb-2 text-[var(--text-primary)]">
                  Memeriksa Tautan…
                </h3>
                <p className="text-[14px] max-w-sm text-[var(--text-secondary)]">
                  Mohon tunggu sebentar, kami sedang memvalidasi tautan reset Anda.
                </p>
              </div>
            )}

            {status === 'invalid' && (
              /* ── Tautan tidak valid ─────────────────── */
              <div className="flex flex-col items-center justify-center py-4 animate-fade-in text-center">
                <div className="w-14 h-14 rounded-[14px] flex items-center justify-center mb-5" style={{ background: 'var(--bahaya-lembut)', color: 'var(--bahaya-tinta)' }}>
                  <SikapIcon name="warning" size={24} />
                </div>
                <h3 className="text-xl font-bold tracking-tight mb-2 text-[var(--text-primary)]">
                  Tautan Reset Tidak Valid
                </h3>
                <p className="text-[14px] max-w-sm mb-3 text-[var(--text-secondary)]">
                  Tautan reset tidak valid atau sudah kedaluwarsa. Password Anda tidak berubah.
                </p>
                <p className="text-[13px] max-w-sm mb-8 text-[var(--text-tertiary)]">
                  Silakan minta tautan baru melalui tombol <span className="font-semibold">Lupa Password</span> di
                  halaman login.
                </p>
                <Link href="/login" className="w-full">
                  <Button
                    className="w-full h-12 rounded-xl font-semibold"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Kembali ke Halaman Login
                  </Button>
                </Link>
              </div>
            )}

            {status === 'ready' && (
              /* ── Form password baru ─────────────────── */
              <div className="animate-fade-in">
                <div className="text-center mb-8">
                  <div className="mx-auto flex justify-center mb-4">
                    <Logo size={64} />
                  </div>
                  <h2 className="text-[24px] font-bold text-[var(--text-primary)] tracking-tight mb-2">
                    Buat Password Baru
                  </h2>
                  <p className="text-[14px] text-[var(--text-secondary)]">
                    Akun Anda terverifikasi. Masukkan password baru untuk melanjutkan.
                  </p>
                </div>

                {error && (
                  <div className="mb-6 flex items-start gap-3 p-3.5 rounded-[12px] animate-fade-in" style={{ background: 'var(--bahaya-lembut)', color: 'var(--bahaya-tinta)' }}>
                    <SikapIcon name="warning" size={16} className="mt-0.5 flex-shrink-0" />
                    <p className="text-[13px] font-medium">{error}</p>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label htmlFor="new-password" className="block text-[13px] font-medium mb-2 text-[var(--tinta)]">
                      Password Baru
                    </label>
                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--redup)]">
                        <SikapIcon name="lock" size={17} />
                      </div>
                      <Input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={`Minimal ${MIN_PASSWORD_LENGTH} karakter`}
                        required
                        autoFocus
                        autoComplete="new-password"
                        className="pl-12 pr-12 h-11 rounded-[10px] text-[14px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[var(--redup)] hover:text-[var(--tinta)] transition-colors"
                      >
                        <SikapIcon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="confirm-password" className="block text-[13px] font-medium mb-2 text-[var(--tinta)]">
                      Konfirmasi Password
                    </label>
                    <div className="relative">
                      <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--redup)]">
                        <SikapIcon name="lock" size={17} />
                      </div>
                      <Input
                        id="confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi password baru"
                        required
                        autoComplete="new-password"
                        className="pl-12 pr-12 h-11 rounded-[10px] text-[14px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[var(--redup)] hover:text-[var(--tinta)] transition-colors"
                      >
                        <SikapIcon name={showConfirmPassword ? 'eyeOff' : 'eye'} size={17} />
                      </button>
                    </div>
                  </div>

                  <div className="pt-4">
                    <Button
                      type="submit"
                      loading={loading}
                      className="w-full h-11 rounded-[10px] font-medium"
                    >
                      <SikapIcon name="check" size={16} />
                      <span>Simpan Password Baru</span>
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>

          <div className="mt-6 text-center border-t pt-5" style={{ borderColor: 'var(--garis)' }}>
            <p className="text-[11.5px] font-medium" style={{ color: 'var(--redup)' }}>
              © {new Date().getFullYear()} BPS Kabupaten Belitung
            </p>
            <p className="text-[11.5px] mt-1" style={{ color: 'var(--redup)' }}>
              Sistem Informasi Capaian Kinerja Pegawai
            </p>
          </div>
        </div>
    </div>
  );
}
