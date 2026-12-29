"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import s from './curtain-transition.module.css';

type CurtainPhase = 'idle' | 'tugging' | 'closing' | 'holding' | 'opening';

interface CurtainHandoffOptions {
  name?: string | null;
  /** Dipanggil TEPAT ketika tirai sudah menutup 100% layar agar mount dashboard tidak memacetkan animasi */
  onClosed?: () => void;
}

interface CurtainContextValue {
  phase: CurtainPhase;
  beginAuthTug: () => void;
  cancelAuthTug: () => void;
  startCurtainHandoff: (opts?: CurtainHandoffOptions) => void;
  resetCurtain: () => void;
}

const CurtainContext = createContext<CurtainContextValue | null>(null);

export function useCurtainTransition(): CurtainContextValue {
  const ctx = useContext(CurtainContext);
  if (!ctx) {
    return {
      phase: 'idle',
      beginAuthTug: () => {},
      cancelAuthTug: () => {},
      startCurtainHandoff: () => {},
      resetCurtain: () => {},
    };
  }
  return ctx;
}

// Dua ujung bebas kain di Frame 1 yang tepi atas, kanan, dan bawahnya murni ruang langit kosong
const WIND_PATCHES = [
  { x0: 0.712, y0: 0.496, x1: 0.768, y1: 0.594, ampX: 2.6, ampY: 2.4, phaseOff: 0.0 },
  { x0: 0.730, y0: 0.668, x1: 0.776, y1: 0.776, ampX: 2.2, ampY: 1.8, phaseOff: 1.7 },
] as const;

// Skala lebar pull-sheet.webp terhadap frame dasar 1344px (2700 / 1344)
const SHEET_WIDTH_RATIO = 2700 / 1344;
// Posisi akhir pull-sheet saat 100% tirai padat menutup seluruh layar dari kiri ke kanan
const SEALED_OFFSET_RATIO = -0.92;
const PULL_START_OFFSET = 0.34;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Kurva pear.no: peluncuran tegas dengan deselerasi panjang yang halus */
function easePress(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3.2);
}

function easeInOutQuart(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 8 * c * c * c * c : 1 - Math.pow(-2 * c + 2, 4) / 2;
}

interface StageRect {
  dx: number;
  dy: number;
  drawW: number;
  drawH: number;
  clipTop: number;
  clipH: number;
}

function computeStageRect(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  mobileWindowMode: boolean
): StageRect {
  if (mobileWindowMode) {
    const winTop = 56;
    const winH = 236;
    const drawH = winH * 1.06;
    const drawW = (imgW / imgH) * drawH;
    const dx = Math.min(0, viewW - drawW + drawW * 0.03);
    const dy = winTop + winH - drawH;
    return { dx, dy, drawW, drawH, clipTop: winTop, clipH: winH };
  }

  const scale = Math.max(viewW / imgW, viewH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const dx = viewW - drawW;
  const dy = viewH - drawH;
  return { dx, dy, drawW, drawH, clipTop: 0, clipH: viewH };
}

/**
 * Buat kanvas offscreen yang sudah diskalakan 1:1 ke ukuran target (× dpr) sekali saja
 * saat resize/load, sehingga animasi per-frame cukup 1x GPU texture blit tanpa resample ulang!
 */
function buildPrescaledCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  dpr: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(targetW * dpr));
  off.height = Math.max(1, Math.round(targetH * dpr));
  const octx = off.getContext('2d');
  if (octx) {
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, off.width, off.height);
  }
  return off;
}

/** Frame 1 diam dengan kibaran halus HANYA pada dua ujung bebas selendang merah & jubah */
function drawIdleWithFabricBreeze(
  ctx: CanvasRenderingContext2D,
  f1: CanvasImageSource,
  srcWTotal: number,
  srcHTotal: number,
  dx: number,
  dy: number,
  drawW: number,
  drawH: number,
  timeSec: number,
  reducedMotion: boolean
) {
  ctx.drawImage(f1, dx, dy, drawW, drawH);
  if (reducedMotion) return;

  for (const patch of WIND_PATCHES) {
    const px = dx + drawW * patch.x0;
    const py = dy + drawH * patch.y0;
    const pw = drawW * (patch.x1 - patch.x0);
    const ph = drawH * (patch.y1 - patch.y0);

    ctx.clearRect(px, py, pw, ph);

    const cols = 6;
    const srcX0 = srcWTotal * patch.x0;
    const srcY0 = srcHTotal * patch.y0;
    const srcW = srcWTotal * (patch.x1 - patch.x0);
    const srcH = srcHTotal * (patch.y1 - patch.y0);
    const colSrcW = srcW / cols;
    const colDstW = pw / cols;

    for (let c = 0; c < cols; c++) {
      const u = c / Math.max(1, cols - 1);
      const weight = u * u;
      const wave = Math.sin(timeSec * 2.6 - u * 3.2 + patch.phaseOff);
      const wave2 = Math.sin(timeSec * 4.3 - u * 5.0 + patch.phaseOff + 1.1);
      const offY = (wave * 0.72 + wave2 * 0.28) * patch.ampY * weight;
      const offX = Math.cos(timeSec * 2.2 - u * 2.4 + patch.phaseOff) * patch.ampX * weight;

      ctx.drawImage(
        f1,
        srcX0 + c * colSrcW,
        srcY0,
        colSrcW + 0.8,
        srcH,
        px + c * colDstW + offX,
        py + offY,
        colDstW + 1.0,
        ph
      );
    }
  }
}

/**
 * Sapuan pembukaan tirai penuh (mode 'opening') dari posisi tertutup persis sama dengan holding
 * meluncur keluar ke kiri menyingkap dashboard SIKAP.
 * NOL ctx.shadowBlur (diganti gradien tepi GPU ringan) agar terkunci 60fps sampai akhir!
 */
function drawOpenSweep(
  ctx: CanvasRenderingContext2D,
  sheet: CanvasImageSource,
  viewW: number,
  viewH: number,
  dx: number,
  dy: number,
  drawW: number,
  drawH: number,
  progress: number
) {
  if (progress >= 0.998) return;

  const ep = easePress(progress);
  const billow = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
  const pinchY = viewH * 0.34;
  const edgeX = viewW * 1.04 - ep * (viewW * 1.44);
  const topX = edgeX + viewW * (0.04 + billow * 0.16);
  const botX = edgeX + viewW * (0.03 + billow * 0.24);

  const traceCurtainPath = (offsetX: number) => {
    const eX = edgeX + offsetX;
    const tX = topX + offsetX;
    const bX = botX + offsetX;
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(tX, -8);
    ctx.bezierCurveTo(
      tX - viewW * 0.04,
      pinchY * 0.45,
      eX + viewW * 0.02,
      pinchY * 0.82,
      eX,
      pinchY
    );
    ctx.bezierCurveTo(
      eX + viewW * 0.02,
      pinchY + (viewH - pinchY) * 0.36,
      bX - viewW * 0.05,
      viewH * 0.78,
      bX,
      viewH + 8
    );
    ctx.lineTo(-12, viewH + 8);
    ctx.closePath();
  };

  // Bayangan lembut tirai pakai linearGradient ringan (<0.2ms, nol Gaussian shadowBlur!)
  const shadowSpan = Math.round(36 + billow * 28);
  const shadowLeft = Math.min(edgeX, topX, botX) - 6;
  const shadowRight = Math.max(edgeX, topX, botX) + shadowSpan;
  if (shadowRight > 0) {
    ctx.save();
    traceCurtainPath(shadowSpan);
    const grad = ctx.createLinearGradient(shadowLeft, 0, shadowRight, 0);
    grad.addColorStop(0, 'rgba(10, 11, 10, 0.34)');
    grad.addColorStop(0.55, 'rgba(10, 11, 10, 0.14)');
    grad.addColorStop(1, 'rgba(10, 11, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  // Gambar kelanjutan kain tenun 1:1 (tanpa resample) sambil meluncur keluar ke kiri
  ctx.save();
  traceCurtainPath(0);
  ctx.clip();
  const sheetW = drawW * SHEET_WIDTH_RATIO;
  const sealedX = dx + drawW * SEALED_OFFSET_RATIO;
  const slideX = sealedX - ep * viewW * 0.34;
  ctx.drawImage(sheet, slideX, dy, sheetW, drawH);
  ctx.restore();
}

export function CurtainTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [phase, setPhase] = useState<CurtainPhase>('idle');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetsRef = useRef<{
    f1: HTMLImageElement | null;
    cornice: HTMLImageElement | null;
    pullSheet: HTMLImageElement | null;
    version: number;
  }>({ f1: null, cornice: null, pullSheet: null, version: 0 });

  const phaseRef = useRef<CurtainPhase>('idle');
  // 0 berarti belum di-anchor; akan di-anchor tepat pada frame rAF pertama agar 0ms skip!
  const phaseStartRef = useRef<number>(0);
  const onClosedRef = useRef<(() => void) | null>(null);
  const closedCallbackFiredRef = useRef<boolean>(false);
  const holdingPaintedRef = useRef<boolean>(false);
  const tugProgressRef = useRef<number>(0);
  const tugTargetRef = useRef<number>(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase === 'holding') {
      holdingPaintedRef.current = false;
    }
  }, [phase]);

  // Preload & pre-decode 3 aset utama ke GPU memory agar 0ms stutter saat tombol Masuk diklik
  useEffect(() => {
    let alive = true;
    const loadAsset = (src: string, key: 'f1' | 'cornice' | 'pullSheet') => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      const done = () => {
        if (!alive) return;
        assetsRef.current[key] = img;
        assetsRef.current.version += 1;
      };
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(done).catch(done);
        } else {
          done();
        }
      };
    };

    loadAsset('/curtain-seq/f1.webp?v=hd', 'f1');
    loadAsset('/curtain-seq/cornice.webp?v=hd', 'cornice');
    loadAsset('/curtain-seq/pull-sheet.webp?v=hd', 'pullSheet');

    return () => {
      alive = false;
    };
  }, []);

  const beginAuthTug = useCallback(() => {
    if (
      phaseRef.current === 'closing' ||
      phaseRef.current === 'holding' ||
      phaseRef.current === 'opening'
    ) {
      return;
    }
    tugTargetRef.current = 1;
    setPhase('tugging');
  }, []);

  const cancelAuthTug = useCallback(() => {
    if (phaseRef.current !== 'tugging') return;
    tugTargetRef.current = 0;
  }, []);

  const startCurtainHandoff = useCallback((opts?: CurtainHandoffOptions) => {
    if (opts?.onClosed) onClosedRef.current = opts.onClosed;
    if (phaseRef.current === 'closing' || phaseRef.current === 'holding') return;
    closedCallbackFiredRef.current = false;
    phaseStartRef.current = 0;
    setPhase('closing');
  }, []);

  const resetCurtain = useCallback(() => {
    tugProgressRef.current = 0;
    tugTargetRef.current = 0;
    phaseStartRef.current = 0;
    onClosedRef.current = null;
    closedCallbackFiredRef.current = false;
    holdingPaintedRef.current = false;
    setPhase('idle');
  }, []);

  // Begitu tirai memasuki fase 'holding' (100% padat menutup layar), baru jalankan navigasi!
  // Ini menjamin mount React dashboard TIDAK pernah membekukan animasi tarik tirai.
  useEffect(() => {
    if (phase !== 'holding') return;
    if (closedCallbackFiredRef.current) return;
    closedCallbackFiredRef.current = true;
    const cb = onClosedRef.current;
    onClosedRef.current = null;
    if (cb) {
      // Beri 1 frame napas agar frame penutupan terakhir pasti ter-commit ke GPU sebelum React mount
      const id = window.requestAnimationFrame(() => cb());
      return () => window.cancelAnimationFrame(id);
    }
  }, [phase]);

  // Setelah rute berpindah dari /login ke dashboard tujuan, tunggu 240ms + 2 rAF
  // agar layout & paint pertama dashboard benar-benar selesai sebelum tirai dibuka 60fps!
  useEffect(() => {
    if (pathname === '/login') return;
    if (phase !== 'holding') return;

    let raf1 = 0;
    let raf2 = 0;
    const timer = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          phaseStartRef.current = 0;
          setPhase('opening');
        });
      });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [pathname, phase]);

  const isOnLogin = pathname === '/login';
  const stageActive = isOnLogin || phase !== 'idle';

  useEffect(() => {
    if (!stageActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    // Cache offscreen 1:1 untuk mencegah resample gambar 3857px setiap frame
    let cacheKey = '';
    let cachedF1: HTMLCanvasElement | null = null;
    let cachedCornice: HTMLCanvasElement | null = null;
    let cachedPullSheet: HTMLCanvasElement | null = null;

    const ensureScaledCaches = (rect: StageRect, mobileMode: boolean) => {
      const { f1, cornice, pullSheet, version } = assetsRef.current;
      const nextKey = `${version}|${Math.round(rect.drawW)}x${Math.round(rect.drawH)}|${dpr}|${mobileMode ? 1 : 0}`;
      if (nextKey === cacheKey) return;
      cacheKey = nextKey;

      cachedF1 = f1 && f1.naturalWidth > 0 ? buildPrescaledCanvas(f1, rect.drawW, rect.drawH, dpr) : null;
      cachedCornice = cornice && cornice.naturalWidth > 0 ? buildPrescaledCanvas(cornice, rect.drawW, rect.drawH, dpr) : null;
      cachedPullSheet =
        pullSheet && pullSheet.naturalWidth > 0
          ? buildPrescaledCanvas(pullSheet, rect.drawW * SHEET_WIDTH_RATIO, rect.drawH, dpr)
          : null;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      cacheKey = '';
      holdingPaintedRef.current = false;
    };

    resize();
    window.addEventListener('resize', resize);

    const CLOSE_DUR = reducedMotion ? 260 : 960;
    const OPEN_DUR = reducedMotion ? 240 : 760;

    const tick = (now: number) => {
      rafRef.current = window.requestAnimationFrame(tick);
      if (document.hidden) return;

      const current = phaseRef.current;
      const timeSec = now * 0.001;
      const { f1, cornice, pullSheet } = assetsRef.current;

      // Update antisipasi halus saat kredensial diperiksa
      if (current === 'tugging') {
        const diff = tugTargetRef.current - tugProgressRef.current;
        tugProgressRef.current += diff * 0.14;
        if (tugTargetRef.current === 0 && tugProgressRef.current < 0.008) {
          tugProgressRef.current = 0;
          setPhase('idle');
        }
      } else if (current === 'idle') {
        tugProgressRef.current = 0;
      }

      if (!f1 || f1.naturalWidth === 0) return;

      const isMobile = width <= 900;
      const mobileWindowMode =
        isMobile && current !== 'closing' && current !== 'holding' && current !== 'opening';
      const rect = computeStageRect(f1.naturalWidth, f1.naturalHeight, width, height, mobileWindowMode);
      ensureScaledCaches(rect, mobileWindowMode);

      const sheetW = rect.drawW * SHEET_WIDTH_RATIO;
      const f1Src = cachedF1 ?? f1;
      const f1SrcW = cachedF1 ? cachedF1.width : f1.naturalWidth;
      const f1SrcH = cachedF1 ? cachedF1.height : f1.naturalHeight;
      const corniceSrc = cachedCornice ?? cornice;
      const pullSrc = cachedPullSheet ?? pullSheet;

      // ── FASE 2: TIRAI 100% PADAT MENUTUP LAYAR ──
      // Gambar sekali saja lalu diam agar 100% CPU/GPU bebas untuk mount dashboard di belakang!
      if (current === 'holding') {
        if (!holdingPaintedRef.current && pullSrc) {
          ctx.clearRect(0, 0, width, height);
          const sealedX = rect.dx + rect.drawW * SEALED_OFFSET_RATIO;
          ctx.drawImage(pullSrc, sealedX, rect.dy, sheetW, rect.drawH);
          holdingPaintedRef.current = true;
        }
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // ── FASE 3: MENYINGKAP TIRAI DI ATAS DASHBOARD YANG SUDAH TERPASANG ──
      if (current === 'opening') {
        if (phaseStartRef.current === 0) {
          phaseStartRef.current = now;
        }
        const op = Math.min(1, Math.max(0, (now - phaseStartRef.current) / OPEN_DUR));
        if (pullSrc) {
          drawOpenSweep(ctx, pullSrc, width, height, rect.dx, rect.dy, rect.drawW, rect.drawH, op);
        }
        if (op >= 1) {
          ctx.clearRect(0, 0, width, height);
          phaseStartRef.current = 0;
          setPhase('idle');
        }
        return;
      }

      ctx.save();
      if (mobileWindowMode) {
        ctx.beginPath();
        ctx.rect(0, rect.clipTop, width, rect.clipH);
        ctx.clip();
      }

      // ── FASE 0: DIAM DI /LOGIN (dengan angin halus di ujung selendang & antisipasi tug) ──
      if (current === 'idle' || current === 'tugging') {
        const tugShift = -tugProgressRef.current * 14;
        if (tugProgressRef.current > 0.01 && corniceSrc) {
          ctx.drawImage(corniceSrc, rect.dx, rect.dy, rect.drawW, rect.drawH);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, width, rect.dy + rect.drawH * 0.855);
          ctx.clip();
          drawIdleWithFabricBreeze(
            ctx,
            f1Src,
            f1SrcW,
            f1SrcH,
            rect.dx + tugShift,
            rect.dy,
            rect.drawW,
            rect.drawH,
            timeSec,
            reducedMotion
          );
          ctx.restore();
        } else {
          drawIdleWithFabricBreeze(
            ctx,
            f1Src,
            f1SrcW,
            f1SrcH,
            rect.dx,
            rect.dy,
            rect.drawW,
            rect.drawH,
            timeSec,
            reducedMotion
          );
        }
        ctx.restore();
        return;
      }

      // ── FASE 1: LOGIN BERHASIL — LUNCURAN 60FPS KONTINU TARIKAN TIRAI PENUH ──
      if (phaseStartRef.current === 0) {
        phaseStartRef.current = now;
      }
      const raw = Math.min(1, Math.max(0, (now - phaseStartRef.current) / CLOSE_DUR));

      // 1. Balkon marmer klasik selalu diam kokoh di latar belakang (0px bergeser!)
      if (corniceSrc && raw < 0.82) {
        ctx.drawImage(corniceSrc, rect.dx, rect.dy, rect.drawW, rect.drawH);
      }

      // 2. Luncuran satu kain 1:1 tanpa resample & tanpa 18-strip tearing
      const handoffEnd = 0.16;
      const glideP = easeInOutQuart(raw);
      const sheetX =
        rect.dx + rect.drawW * (PULL_START_OFFSET + (SEALED_OFFSET_RATIO - PULL_START_OFFSET) * glideP);
      // Irama langkah amat halus yang mereda sempurna ke 0 sebelum akhir tarikan
      const gaitEnvelope = Math.sin(glideP * Math.PI) * (1 - glideP);
      const gaitY = reducedMotion
        ? 0
        : -Math.abs(Math.sin(glideP * Math.PI * 2.5)) * (rect.drawH * 0.007) * gaitEnvelope;

      if (raw < handoffEnd) {
        const h = smoothstep(0, handoffEnd, raw);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, rect.dy + rect.drawH * 0.855);
        ctx.clip();
        ctx.globalAlpha = 1 - h;
        ctx.drawImage(f1Src, rect.dx - h * rect.drawW * 0.05, rect.dy, rect.drawW, rect.drawH);
        ctx.restore();

        if (pullSrc) {
          ctx.save();
          ctx.globalAlpha = h;
          ctx.drawImage(pullSrc, sheetX, rect.dy + gaitY, sheetW, rect.drawH);
          ctx.restore();
        }
      } else if (pullSrc) {
        ctx.drawImage(pullSrc, sheetX, rect.dy + gaitY, sheetW, rect.drawH);
      }

      ctx.restore();

      if (raw >= 1) {
        holdingPaintedRef.current = true;
        phaseStartRef.current = 0;
        setPhase('holding');
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
    };
  }, [stageActive]);

  const value = useMemo<CurtainContextValue>(
    () => ({
      phase,
      beginAuthTug,
      cancelAuthTug,
      startCurtainHandoff,
      resetCurtain,
    }),
    [phase, beginAuthTug, cancelAuthTug, startCurtainHandoff, resetCurtain]
  );

  const isElevated = phase === 'closing' || phase === 'holding' || phase === 'opening';

  return (
    <CurtainContext.Provider value={value}>
      {children}

      {stageActive && (
        <div
          className={`${s.overlay} ${isElevated ? s.overlayElevated : s.overlayStage}`}
          aria-busy={phase === 'closing' || phase === 'holding'}
        >
          <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />
        </div>
      )}
    </CurtainContext.Provider>
  );
}
