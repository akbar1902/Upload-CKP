"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { Route } from 'next';
import { useTheme } from 'next-themes';
import { useCurtainTransition } from '@/components/auth/curtain-transition';
import { createClient } from '@/lib/supabase/client';
import { warmSupabaseConnection } from '@/lib/supabase/warm-connection';
import { useAuth } from '@/hooks/use-auth';
import { SikapIcon } from '@/components/ui/sikap-icon';
import s from './login.module.css';

const ROLE_ROUTES: Record<string, Route> = {
  admin: '/admin',
  pimpinan: '/pimpinan',
  ketua_tim: '/ketua_tim',
  pegawai: '/pegawai',
  anggota: '/pegawai',
};

function routeForRole(role?: string | null): Route {
  return (role && ROLE_ROUTES[role]) || '/pegawai';
}

function safeNextPath(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login')) {
      return next;
    }
  } catch {
    /* abaikan */
  }
  return null;
}

const subscribeEmpty = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

function CrosshairStar({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 11 11"
      width="11"
      height="11"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M5.5 0C5.7 3.2 7.8 5.3 11 5.5C7.8 5.7 5.7 7.8 5.5 11C5.3 7.8 3.2 5.7 0 5.5C3.2 5.3 5.3 3.2 5.5 0Z" />
    </svg>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [errorCount, setErrorCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const mounted = useSyncExternalStore(subscribeEmpty, getClientMounted, getServerMounted);
  const { resolvedTheme, setTheme } = useTheme();
  const {
    phase: curtainPhase,
    beginAuthTug,
    cancelAuthTug,
    startCurtainHandoff,
    resetCurtain,
  } = useCurtainTransition();

  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const navigatingRef = useRef(false);

  const goTo = useCallback(
    (target: Route, displayName?: string | null) => {
      if (navigatingRef.current) return;
      navigatingRef.current = true;
      setRedirecting(true);
      // Hangatkan bundel rute tujuan di latar belakang tanpa mengganggu animasi 60fps
      router.prefetch(target);
      // Mulai tarikan tirai penuh; navigasi baru dijalankan tepat setelah tirai menutup 100% layar
      // sehingga animasi tarik tirai 100% mulus dan dashboard tidak tembus sebelum waktunya
      startCurtainHandoff({
        name: displayName,
        onClosed: () => {
          router.replace(target);
        },
      });
    },
    [router, startCurtainHandoff]
  );

  useEffect(() => {
    void warmSupabaseConnection();
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      goTo((safeNextPath() as Route | null) ?? routeForRole(user.role), user.full_name);
    }
  }, [user, authLoading, goTo]);

  useEffect(() => {
    if (!redirecting) return;
    const timer = setTimeout(() => {
      navigatingRef.current = false;
      setRedirecting(false);
      setLoading(false);
      resetCurtain();
      setError('Halaman tujuan memakan waktu terlalu lama. Silakan coba lagi.');
      setErrorCount((c) => c + 1);
    }, 15_000);
    return () => clearTimeout(timer);
  }, [redirecting, resetCurtain]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setLoading(true);
    beginAuthTug();

    void warmSupabaseConnection();

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError || !data.user) {
        cancelAuthTug();
        setError(
          signInError?.message.includes('Invalid')
            ? 'Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.'
            : (signInError?.message ?? 'Gagal masuk. Periksa koneksi lalu coba lagi.')
        );
        setErrorCount((c) => c + 1);
        setLoading(false);
        return;
      }

      if (typeof document !== 'undefined') {
        document.cookie = 'sikap-session=1; path=/; samesite=lax';
      }

      const metaRole = data.user.user_metadata?.role as string | undefined;
      const metaName = (data.user.user_metadata?.full_name as string | undefined) ?? user?.full_name;
      const next = safeNextPath();
      const target = next ? (next as Route) : (metaRole ? ROLE_ROUTES[metaRole] : undefined);
      if (target) {
        goTo(target, metaName);
      } else {
        startCurtainHandoff({ name: metaName });
      }
    } catch {
      cancelAuthTug();
      setError('Terjadi kendala saat menghubungi server. Silakan coba lagi.');
      setErrorCount((c) => c + 1);
      setLoading(false);
    }
  };

  const onPasswordKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState?.('CapsLock') ?? false);
  };

  const showDomainAction = email.trim().length >= 2 && !email.includes('@');

  const appendBpsDomain = () => {
    const clean = email.trim().replace(/@.*$/, '');
    setEmail(`${clean}@bps.go.id`);
    passwordInputRef.current?.focus();
  };

  const isDark = mounted && resolvedTheme === 'dark';
  const isDrawing = curtainPhase === 'closing' || curtainPhase === 'holding';

  return (
    <div className={`${s.stage} ${isDrawing ? s.stageDrawing : ''}`} inert={redirecting}>
      {/* Kisi arsitektural 1px + 4 bintang silang tipis (duduk di atas kanvas panggung z-index 2) */}
      <div className={s.gridOverlay} aria-hidden="true">
        <span className={s.ruleLeft} />
        <span className={s.ruleRight} />
        <span className={s.ruleTop} />
        <span className={s.ruleBottom} />
        <CrosshairStar className={`${s.star} ${s.starTL}`} />
        <CrosshairStar className={`${s.star} ${s.starTR}`} />
        <CrosshairStar className={`${s.star} ${s.starBL}`} />
        <CrosshairStar className={`${s.star} ${s.starBR}`} />
      </div>

      {/* Baris atas tenang — sejajar ketat dengan sumbu kiri */}
      <header className={s.header}>
        <div className={s.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sikap-icon.svg" alt="" className={`${s.mark} ${s.markDay}`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sikap-icon-dark.svg" alt="" className={`${s.mark} ${s.markNight}`} />
          <span className={s.brandName}>SIKAP</span>
        </div>

        <nav className={s.nav} aria-label="Utilitas halaman masuk">
          <button
            type="button"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            className={s.themeBtn}
            aria-label="Ganti tema terang atau gelap"
            title={isDark ? 'Mode terang' : 'Mode gelap'}
          >
            <SikapIcon name={isDark ? 'sun' : 'moon'} size={14} />
            <span className={s.themeBtnLabel}>
              {mounted ? (isDark ? 'Terang' : 'Gelap') : 'Tema'}
            </span>
          </button>
        </nav>
      </header>

      {/* Slot panggung figur khusus mobile */}
      <div className={s.mobileStageSpacer} aria-hidden="true" />

      {/* Kolom masuk editorial minimalis — sejajar lurus dengan sumbu grid */}
      <main className={s.main}>
        <div className={s.authBlock}>
          <div className={s.copy}>
            <h1 className={s.headline}>Rekap capaian kinerja</h1>
            <p className={s.subhead}>Masuk dengan akun email BPS Anda</p>
          </div>

          {error && (
            <div key={errorCount} className={s.alert} role="alert">
              <SikapIcon name="error" size={15} className={s.alertIcon} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className={s.form}>
            <div className={s.field}>
              <div className={s.labelRow}>
                <label htmlFor="email" className={s.label}>Email</label>
                {showDomainAction && (
                  <button
                    type="button"
                    className={s.domainBtn}
                    onClick={appendBpsDomain}
                  >
                    + @bps.go.id
                  </button>
                )}
              </div>
              <div className={s.inputWrap}>
                <input
                  id="email"
                  type="email"
                  className={s.input}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="nama@bps.go.id"
                  autoComplete="username"
                  inputMode="email"
                  required
                  autoFocus
                />
                <span className={s.focusBar} aria-hidden="true" />
              </div>
            </div>

            <div className={s.field}>
              <label htmlFor="password" className={s.label}>Kata sandi</label>
              <div className={s.inputWrap}>
                <input
                  ref={passwordInputRef}
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className={`${s.input} ${s.inputWithAction}`}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  onFocus={() => { void warmSupabaseConnection(); }}
                  onKeyDown={onPasswordKey}
                  onKeyUp={onPasswordKey}
                  onBlur={() => setCapsLock(false)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  aria-describedby="password-hint"
                  required
                />
                <button
                  type="button"
                  className={s.eye}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                >
                  <SikapIcon name={showPassword ? 'eyeOff' : 'eye'} size={15} />
                </button>
                <span className={s.focusBar} aria-hidden="true" />
              </div>

              <div className={s.hintSlot}>
                {capsLock ? (
                  <p id="password-hint" className={s.caps} role="status">
                    <SikapIcon name="warning" size={13} />
                    <span>Caps Lock aktif</span>
                  </p>
                ) : (
                  <p id="password-hint" className={s.hint}>
                    Lupa kata sandi? Hubungi Admin Kepegawaian
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              className={s.submit}
              disabled={loading}
              aria-busy={loading}
            >
              {loading ? (
                <>
                  <span>Memeriksa…</span>
                  <span className={s.spinner} aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>Masuk</span>
                  <SikapIcon name="arrowRight" size={15} className={s.submitArrow} />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      {/* Kaki kisi editorial — tenang tanpa garis pemisah berlebihan */}
      <footer className={s.footer}>
        <span className={s.footMeta}>BPS Kabupaten Belitung</span>
        <Link href="/privasi" className={s.footLink}>
          Kebijakan privasi
        </Link>
      </footer>
    </div>
  );
}
