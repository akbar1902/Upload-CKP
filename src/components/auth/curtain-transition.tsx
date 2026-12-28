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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Kurva pear.no: peluncuran tegas dengan deselerasi panjang yang halus */
function easePress(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3.0);
}

function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function computeStageRect(
  imgW: number,
  imgH: number,
  viewW: number,
  viewH: number,
  mobileWindowMode: boolean
) {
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

/** Frame 1 diam dengan kibaran halus HANYA pada dua ujung bebas selendang merah & jubah */
function drawIdleWithFabricBreeze(
  ctx: CanvasRenderingContext2D,
  f1: HTMLImageElement,
  dx: number,
  dy: number,
  drawW: number,
  drawH: number,
  timeSec: number,
  reducedMotion: boolean
) {
  ctx.drawImage(f1, dx, dy, drawW, drawH);
  if (reducedMotion) return;

  const sw = f1.naturalWidth;
  const sh = f1.naturalHeight;

  for (const patch of WIND_PATCHES) {
    const px = dx + drawW * patch.x0;
    const py = dy + drawH * patch.y0;
    const pw = drawW * (patch.x1 - patch.x0);
    const ph = drawH * (patch.y1 - patch.y0);

    ctx.clearRect(px, py, pw, ph);

    const cols = 6;
    const srcX0 = sw * patch.x0;
    const srcY0 = sh * patch.y0;
    const srcW = sw * (patch.x1 - patch.x0);
    const srcH = sh * (patch.y1 - patch.y0);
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
 * Gambar panorama pull-sheet.webp (figur melangkah + kain tenun kotak-kotak utuh 2700px)
 * dengan riak gelombang kain amat halus agar terasa hidup di 60fps tanpa ghosting.
 */
function drawPullSheet(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  y: number,
  sheetW: number,
  sheetH: number,
  timeSec: number,
  waveAmp: number,
  reducedMotion: boolean
) {
  if (reducedMotion || waveAmp <= 0.1) {
    ctx.drawImage(sheet, x, y, sheetW, sheetH);
    return;
  }

  // 18 strip horizontal untuk riak kain halus di area kain sebelah kanan tubuh (nol goyang pada figur!)
  const strips = 18;
  const srcH = sheet.naturalHeight / strips;
  const dstH = sheetH / strips;

  for (let i = 0; i < strips; i++) {
    const v = (i + 0.5) / strips;
    const ripple = Math.sin(timeSec * 5.0 - v * 6.4) * waveAmp * Math.sin(v * Math.PI);
    ctx.drawImage(
      sheet,
      0,
      i * srcH,
      sheet.naturalWidth,
      srcH + 0.8,
      x + ripple,
      y + i * dstH,
      sheetW,
      dstH + 0.9
    );
  }
}

/**
 * Sapuan pembukaan tirai penuh (mode 'open') dari posisi tertutup persis sama dengan holding
 * meluncur keluar ke kiri menyingkap dashboard SIKAP yang sudah selesai dirender.
 */
function drawOpenSweep(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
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
  const edgeX = viewW * 1.06 - ep * (viewW * 1.46);
  const topX = edgeX + viewW * (0.05 + billow * 0.18);
  const botX = edgeX + viewW * (0.04 + billow * 0.26);

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(topX, -8);
    ctx.bezierCurveTo(
      topX - viewW * 0.04,
      pinchY * 0.45,
      edgeX + viewW * 0.02,
      pinchY * 0.82,
      edgeX,
      pinchY
    );
    ctx.bezierCurveTo(
      edgeX + viewW * 0.02,
      pinchY + (viewH - pinchY) * 0.36,
      botX - viewW * 0.05,
      viewH * 0.78,
      botX,
      viewH + 8
    );
    ctx.lineTo(-12, viewH + 8);
    ctx.closePath();
  };

  // Bayangan lembut tirai jatuh ke atas dashboard SIKAP saat tersingkap
  ctx.save();
  ctx.shadowColor = 'rgba(10, 11, 10, 0.42)';
  ctx.shadowBlur = Math.round(24 + billow * 20);
  ctx.shadowOffsetX = 14;
  ctx.shadowOffsetY = 4;
  tracePath();
  ctx.fillStyle = '#222220';
  ctx.fill();
  ctx.restore();

  // Gambar kelanjutan kain tenun yang sama persis sambil meluncur keluar ke kiri
  ctx.save();
  tracePath();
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
  }>({ f1: null, cornice: null, pullSheet: null });

  const phaseRef = useRef<CurtainPhase>('idle');
  const startedAtRef = useRef<number>(0);
  const onClosedRef = useRef<(() => void) | null>(null);
  const closedCallbackFiredRef = useRef<boolean>(false);
  const tugProgressRef = useRef<number>(0);
  const tugTargetRef = useRef<number>(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Preload & pre-decode 3 aset utama ke GPU memory agar 0ms stutter saat tombol Masuk diklik
  useEffect(() => {
    let alive = true;
    const loadAsset = (src: string, key: 'f1' | 'cornice' | 'pullSheet') => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      const done = () => {
        if (alive) assetsRef.current[key] = img;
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
    startedAtRef.current = performance.now();
    setPhase('closing');
  }, []);

  const resetCurtain = useCallback(() => {
    tugProgressRef.current = 0;
    tugTargetRef.current = 0;
    onClosedRef.current = null;
    closedCallbackFiredRef.current = false;
    setPhase('idle');
  }, []);

  // Begitu tirai memasuki fase 'holding' (100% padat menutup layar), baru jalankan navigasi!
  // Ini menjamin mount React dashboard TIDAK pernah membekukan animasi tarik tirai
  // dan skeleton dashboard TIDAK pernah tembus terlihat di tengah tarikan!
  useEffect(() => {
    if (phase !== 'holding') return;
    if (closedCallbackFiredRef.current) return;
    closedCallbackFiredRef.current = true;
    const cb = onClosedRef.current;
    onClosedRef.current = null;
    if (cb) cb();
  }, [phase]);

  // Setelah rute berpindah dari /login ke dashboard tujuan, beri jeda 240ms agar frame pertama
  // dashboard sudah tergambar di balik tirai, lalu buka tirai dengan mulus!
  useEffect(() => {
    if (pathname === '/login') return;
    if (phase !== 'holding') return;

    const timer = window.setTimeout(() => {
      startedAtRef.current = performance.now();
      setPhase('opening');
    }, 260);

    return () => window.clearTimeout(timer);
  }, [pathname, phase]);

  const isOnLogin = pathname === '/login';
  const stageActive = isOnLogin || phase !== 'idle';

  useEffect(() => {
    if (!stageActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    };

    resize();
    window.addEventListener('resize', resize);

    const CLOSE_DUR = reducedMotion ? 260 : 1080;
    const OPEN_DUR = reducedMotion ? 260 : 840;

    const tick = (now: number) => {
      rafRef.current = window.requestAnimationFrame(tick);
      if (document.hidden) return;

      const current = phaseRef.current;
      const timeSec = now * 0.001;
      const { f1, cornice, pullSheet } = assetsRef.current;

      ctx.clearRect(0, 0, width, height);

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
      const mobileWindowMode = isMobile && current !== 'closing' && current !== 'holding' && current !== 'opening';
      const rect = computeStageRect(f1.naturalWidth, f1.naturalHeight, width, height, mobileWindowMode);
      const sheetW = rect.drawW * SHEET_WIDTH_RATIO;

      // ── FASE 3: MENYINGKAP TIRAI DI ATAS DASHBOARD YANG SUDAH TERPASANG ──
      if (current === 'opening') {
        const op = Math.min(1, (now - startedAtRef.current) / OPEN_DUR);
        if (pullSheet) {
          drawOpenSweep(ctx, pullSheet, width, height, rect.dx, rect.dy, rect.drawW, rect.drawH, op);
        }
        if (op >= 1) {
          ctx.clearRect(0, 0, width, height);
          setPhase('idle');
        }
        return;
      }

      // ── FASE 2: TIRAI 100% PADAT MENUTUP LAYAR SAMBIL DASHBOARD DIMUAT DI BELAKANG ──
      if (current === 'holding') {
        if (pullSheet) {
          const sealedX = rect.dx + rect.drawW * SEALED_OFFSET_RATIO;
          const breathe = reducedMotion ? 0 : Math.sin(timeSec * 1.5) * 3;
          ctx.drawImage(pullSheet, sealedX + breathe, rect.dy, sheetW, rect.drawH);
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
        if (tugProgressRef.current > 0.01 && cornice) {
          // Balkon marmer tetap diam 0px, figur & tirai bergeser antisipasi halus
          ctx.drawImage(cornice, rect.dx, rect.dy, rect.drawW, rect.drawH);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, width, rect.dy + rect.drawH * 0.855);
          ctx.clip();
          drawIdleWithFabricBreeze(ctx, f1, rect.dx + tugShift, rect.dy, rect.drawW, rect.drawH, timeSec, reducedMotion);
          ctx.restore();
        } else {
          drawIdleWithFabricBreeze(ctx, f1, rect.dx, rect.dy, rect.drawW, rect.drawH, timeSec, reducedMotion);
        }
        ctx.restore();
        return;
      }

      // ── FASE 1: LOGIN BERHASIL — LUNCURAN 60FPS KONTINU TARIKAN TIRAI PENUH ──
      const raw = Math.min(1, (now - startedAtRef.current) / CLOSE_DUR);
      if (raw >= 1) {
        setPhase('holding');
      }

      // 1. Balkon marmer klasik selalu diam kokoh di latar belakang (0px bergeser!)
      if (cornice) {
        ctx.drawImage(cornice, rect.dx, rect.dy, rect.drawW, rect.drawH);
      }

      // 2. Peluncuran singkat (0..18%) mengantar figur diam f1 masuk ke langkah tarikan penuh,
      //    lalu 18..100% adalah LUNCURAN 60FPS SOLID SATU KAIN KONTINU (NOL GHOSTING, NOL SKIP!)
      const handoffEnd = 0.18;
      const glideP = easeInOutCubic(raw);
      // Mulai dari posisi kanan (+0.36 drawW -> tangan berada tepat di kanan figur diam)
      // meluncur mulus sampai SEALED_OFFSET_RATIO (-0.92 drawW -> tirai menutup 100% layar!)
      const startOffset = 0.34;
      const sheetX = rect.dx + rect.drawW * (startOffset + (SEALED_OFFSET_RATIO - startOffset) * glideP);
      // Irama langkah lembut saat melintasi balkon marmer
      const gaitY =
        reducedMotion
          ? 0
          : -Math.abs(Math.sin(glideP * Math.PI * 3.0)) * (rect.drawH * 0.009) * (1 - glideP);

      if (raw < handoffEnd) {
        const h = smoothstep(0, handoffEnd, raw);
        // f1 cepat melangkah kiri dan menghilang singkat dalam 180ms (bukan slideshow lambat!)
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, rect.dy + rect.drawH * 0.855);
        ctx.clip();
        ctx.globalAlpha = 1 - h;
        ctx.drawImage(f1, rect.dx - h * rect.drawW * 0.07, rect.dy, rect.drawW, rect.drawH);
        ctx.restore();

        if (pullSheet) {
          ctx.save();
          ctx.globalAlpha = h;
          drawPullSheet(ctx, pullSheet, sheetX, rect.dy + gaitY, sheetW, rect.drawH, timeSec, 3.2, reducedMotion);
          ctx.restore();
        }
      } else if (pullSheet) {
        // 100% OPAQUE (globalAlpha = 1) — NOL tembus, NOL bayangan ganda, mulus 60fps!
        const waveAmp = Math.sin(glideP * Math.PI) * 4.0;
        drawPullSheet(ctx, pullSheet, sheetX, rect.dy + gaitY, sheetW, rect.drawH, timeSec, waveAmp, reducedMotion);
      }

      ctx.restore();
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
