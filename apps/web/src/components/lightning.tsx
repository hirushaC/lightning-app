'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

/**
 * Procedural lightning. Bolts are built by midpoint displacement with a few forked branches and
 * drawn with layered strokes (no shadowBlur, which is expensive on phones).
 *
 * Safety (WCAG 2.3.1): there is never more than one strike per second, bolts fade smoothly with
 * no flicker, there is no full-screen flash, and the glow stays small and dim. Everything is
 * skipped when the visitor prefers reduced motion or has switched effects off.
 */

/** Minimum gap between strikes. One per second keeps us far below the 3 flashes per second limit. */
export const MIN_STRIKE_GAP_MS = 1000;
/** Fired on window each time a strike is actually drawn; tests count these. */
export const FLASH_EVENT = 'lightning:flash';

const PREF_KEY = 'lightning:effects';
const prefListeners = new Set<() => void>();

function readEffectsPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

/** The visitor's own switch for lightning and glow effects, remembered on this device. */
export function setEffectsEnabled(on: boolean) {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch {
    /* storage unavailable: the choice just lasts until reload */
  }
  prefListeners.forEach((l) => l());
}

export function useEffectsEnabled(): boolean {
  return useSyncExternalStore(
    (cb) => {
      prefListeners.add(cb);
      window.addEventListener('storage', cb);
      return () => {
        prefListeners.delete(cb);
        window.removeEventListener('storage', cb);
      };
    },
    readEffectsPref,
    () => true,
  );
}

/** Small switch for the footer or header. */
export function EffectsToggle({ className }: { className?: string }) {
  const on = useEffectsEnabled();
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => setEffectsEnabled(!on)} className={className ?? 'btn btn-ghost btn-sm'}>
      animations {on ? 'on' : 'off'}
    </button>
  );
}

/** Low-end phones and data savers get no ambient strikes. */
function isLowEnd(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    (n.hardwareConcurrency != null && n.hardwareConcurrency <= 4) ||
    (n.deviceMemory != null && n.deviceMemory <= 4) ||
    n.connection?.saveData === true
  );
}

type Pt = [number, number];
interface Bolt {
  paths: { pts: Pt[]; width: number }[];
  glow: Pt;
  born: number;
  life: number;
}

export interface StrikeOptions {
  /** 0..1 horizontal position of the strike. Random when omitted. */
  x?: number;
  /** 0..1 how far down the screen the bolt reaches (capped at 0.55). */
  depth?: number;
  /** 0.4 small accent .. 1.2 big moment. */
  intensity?: number;
}

const STRIKE_EVENT = 'lightning:strike';

/** Fire a strike from anywhere (for example a live-update handler) without a React context. */
export function emitStrike(opts: StrikeOptions = {}) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<StrikeOptions>(STRIKE_EVENT, { detail: opts }));
}

function jagged(a: Pt, b: Pt, displace: number, depth: number, out: Pt[]) {
  if (depth === 0) {
    out.push(b);
    return;
  }
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const off = (Math.random() - 0.5) * displace;
  const mid: Pt = [mx + (-dy / len) * off, my + (dx / len) * off];
  jagged(a, mid, displace / 2, depth - 1, out);
  jagged(mid, b, displace / 2, depth - 1, out);
}

function makeBolt(w: number, h: number, o: Required<Pick<StrikeOptions, 'x' | 'depth' | 'intensity'>>): Bolt {
  const start: Pt = [o.x * w + (Math.random() - 0.5) * w * 0.06, -20];
  const end: Pt = [start[0] + (Math.random() - 0.5) * w * 0.2, h * Math.min(o.depth, 0.55)];
  const main: Pt[] = [start];
  jagged(start, end, Math.min(w, h) * 0.2, 7, main);
  const paths = [{ pts: main, width: 2.6 * o.intensity }];
  const forks = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < forks; i++) {
    const from = main[Math.floor(main.length * (0.2 + Math.random() * 0.6))]!;
    const angle = Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    const reach = h * (0.05 + Math.random() * 0.12) * o.intensity;
    const to: Pt = [from[0] + Math.cos(angle) * reach, from[1] + Math.sin(angle) * reach];
    const fork: Pt[] = [from];
    jagged(from, to, reach * 0.45, 5, fork);
    paths.push({ pts: fork, width: 1.2 * o.intensity });
  }
  return { paths, glow: start, born: performance.now(), life: 900 };
}

const Ctx = createContext<(opts?: StrikeOptions) => void>(() => {});
export const useLightning = () => useContext(Ctx);

export function LightningProvider({
  children,
  ambient,
}: {
  children: ReactNode;
  /** Random background strikes every min..max milliseconds. Skipped on low-end devices. */
  ambient?: { min: number; max: number; intensity?: number };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bolts = useRef<Bolt[]>([]);
  const frame = useRef<number | null>(null);
  const lastStrike = useRef(-Infinity);
  const blocked = useRef(false);
  const enabled = useEffectsEnabled();

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const now = performance.now();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    bolts.current = bolts.current.filter((b) => now - b.born < b.life);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of bolts.current) {
      const age = (now - b.born) / b.life;
      // Smooth fade, no flicker: a sudden on/off pattern is what makes flashing dangerous.
      const alpha = (1 - age) ** 1.6;
      // Small, dim glow around the top of the bolt instead of lighting the whole page.
      const gr = ctx.createRadialGradient(b.glow[0], b.glow[1], 0, b.glow[0], b.glow[1], 140);
      gr.addColorStop(0, `rgba(190,210,255,${0.18 * alpha})`);
      gr.addColorStop(1, 'rgba(190,210,255,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(b.glow[0] - 140, b.glow[1] - 140, 280, 280);
      for (const p of b.paths) {
        ctx.beginPath();
        p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        // Layered strokes fake the glow without shadowBlur.
        ctx.strokeStyle = `rgba(150,185,255,${0.12 * alpha})`;
        ctx.lineWidth = p.width * 6;
        ctx.stroke();
        ctx.strokeStyle = `rgba(190,210,255,${0.3 * alpha})`;
        ctx.lineWidth = p.width * 3;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * alpha})`;
        ctx.lineWidth = p.width;
        ctx.stroke();
      }
    }
    frame.current = bolts.current.length ? requestAnimationFrame(draw) : null;
  }, []);

  const strike = useCallback(
    (opts: StrikeOptions = {}) => {
      if (blocked.current || typeof window === 'undefined') return;
      const now = performance.now();
      if (now - lastStrike.current < MIN_STRIKE_GAP_MS) return;
      lastStrike.current = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const x = opts.x ?? 0.15 + Math.random() * 0.7;
      const intensity = Math.min(opts.intensity ?? 1, 1.2);
      bolts.current.push(makeBolt(w, h, { x, depth: opts.depth ?? 0.35 + Math.random() * 0.2, intensity }));
      window.dispatchEvent(new CustomEvent(FLASH_EVENT, { detail: { at: now } }));
      if (frame.current == null) frame.current = requestAnimationFrame(draw);
    },
    [draw],
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    blocked.current = mq.matches || !enabled;
    const onMq = () => (blocked.current = mq.matches || !enabled);
    mq.addEventListener('change', onMq);

    // CSS pixels, not device pixels: soft bolts do not need retina resolution and frames stay cheap.
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onEvent = (e: Event) => strike((e as CustomEvent<StrikeOptions>).detail);
    window.addEventListener(STRIKE_EVENT, onEvent);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (ambient && !blocked.current && !isLowEnd()) {
      const schedule = () => {
        timer = setTimeout(() => {
          if (document.visibilityState === 'visible') strike({ intensity: ambient.intensity ?? 0.8 });
          schedule();
        }, ambient.min + Math.random() * (ambient.max - ambient.min));
      };
      timer = setTimeout(() => {
        strike({ intensity: ambient.intensity ?? 0.8 });
        schedule();
      }, 900);
    }

    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('resize', resize);
      window.removeEventListener(STRIKE_EVENT, onEvent);
      if (timer) clearTimeout(timer);
      if (frame.current != null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambient?.min, ambient?.max, ambient?.intensity, strike, enabled]);

  return (
    <Ctx.Provider value={strike}>
      {children}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[55] h-full w-full" />
    </Ctx.Provider>
  );
}
