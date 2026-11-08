'use client';

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';

/**
 * Procedural lightning. Bolts are built by midpoint displacement with a few forked branches,
 * drawn additively with a glow, flicker for a moment and fade. A radial flash lights the page.
 * Everything is skipped when the visitor prefers reduced motion.
 */

type Pt = [number, number];
interface Bolt {
  paths: { pts: Pt[]; width: number }[];
  born: number;
  life: number;
}

export interface StrikeOptions {
  /** 0..1 horizontal position of the strike. Random when omitted. */
  x?: number;
  /** 0..1 how far down the screen the bolt reaches. */
  depth?: number;
  /** 0.4 small accent .. 1.5 big moment. */
  intensity?: number;
  flash?: boolean;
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
  const start: Pt = [o.x * w + (Math.random() - 0.5) * w * 0.1, -20];
  const end: Pt = [start[0] + (Math.random() - 0.5) * w * 0.35, h * o.depth];
  const main: Pt[] = [start];
  jagged(start, end, Math.min(w, h) * 0.32, 7, main);
  const paths = [{ pts: main, width: 2.6 * o.intensity }];
  const forks = 2 + Math.floor(Math.random() * 3 * o.intensity);
  for (let i = 0; i < forks; i++) {
    const from = main[Math.floor(main.length * (0.2 + Math.random() * 0.6))]!;
    const angle = Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    const reach = h * (0.08 + Math.random() * 0.22) * o.intensity;
    const to: Pt = [from[0] + Math.cos(angle) * reach, from[1] + Math.sin(angle) * reach];
    const fork: Pt[] = [from];
    jagged(from, to, reach * 0.45, 5, fork);
    paths.push({ pts: fork, width: 1.2 * o.intensity });
  }
  return { paths, born: performance.now(), life: 520 + 260 * o.intensity };
}

const Ctx = createContext<(opts?: StrikeOptions) => void>(() => {});
export const useLightning = () => useContext(Ctx);

export function LightningProvider({
  children,
  ambient,
}: {
  children: ReactNode;
  /** Random background strikes every min..max milliseconds. */
  ambient?: { min: number; max: number; intensity?: number };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const bolts = useRef<Bolt[]>([]);
  const frame = useRef<number | null>(null);
  const reduced = useRef(false);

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
    const dpr = window.devicePixelRatio || 1;
    for (const b of bolts.current) {
      const age = (now - b.born) / b.life;
      // Flicker hard at the start, then fade out.
      const flicker = age < 0.25 ? (Math.random() > 0.35 ? 1 : 0.15) : 1;
      const alpha = Math.max(0, 1 - age) ** 1.4 * flicker;
      for (const p of b.paths) {
        ctx.beginPath();
        p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * dpr, y * dpr) : ctx.moveTo(x * dpr, y * dpr)));
        ctx.shadowColor = 'rgba(255,255,255,0.95)';
        ctx.shadowBlur = 28 * dpr;
        ctx.strokeStyle = `rgba(180,205,255,${0.55 * alpha})`;
        ctx.lineWidth = p.width * 3.2 * dpr;
        ctx.stroke();
        ctx.shadowBlur = 8 * dpr;
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = p.width * dpr;
        ctx.stroke();
      }
    }
    frame.current = bolts.current.length ? requestAnimationFrame(draw) : null;
  }, []);

  const strike = useCallback(
    (opts: StrikeOptions = {}) => {
      if (reduced.current || typeof window === 'undefined') return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const x = opts.x ?? 0.1 + Math.random() * 0.8;
      const intensity = opts.intensity ?? 1;
      bolts.current.push(makeBolt(w, h, { x, depth: opts.depth ?? 0.45 + Math.random() * 0.4, intensity }));
      if (intensity > 1.1) bolts.current.push(makeBolt(w, h, { x: x + (Math.random() - 0.5) * 0.15, depth: 0.5, intensity: 0.6 }));
      if (opts.flash !== false && flashRef.current) {
        const el = flashRef.current;
        el.style.setProperty('--fx', `${Math.round(x * 100)}%`);
        el.classList.remove('on');
        void el.offsetWidth; // restart the animation
        el.classList.add('on');
      }
      if (frame.current == null) frame.current = requestAnimationFrame(draw);
    },
    [draw],
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced.current = mq.matches;
    const onMq = () => (reduced.current = mq.matches);
    mq.addEventListener('change', onMq);

    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = window.innerWidth * dpr;
      c.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const onEvent = (e: Event) => strike((e as CustomEvent<StrikeOptions>).detail);
    window.addEventListener(STRIKE_EVENT, onEvent);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (ambient) {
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
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambient?.min, ambient?.max, ambient?.intensity, strike]);

  return (
    <Ctx.Provider value={strike}>
      {children}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[55] h-full w-full" />
      <div ref={flashRef} aria-hidden className="lightning-flash" />
    </Ctx.Provider>
  );
}
