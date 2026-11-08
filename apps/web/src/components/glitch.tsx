'use client';

import { useEffect, useState, type ElementType } from 'react';

/** Display text that glitches briefly when `trigger` changes (and once on mount if `onMount`). */
export function GlitchText({
  text,
  trigger,
  onMount,
  as: Tag = 'span',
  className = '',
  duration = 1100,
}: {
  text: string;
  trigger?: unknown;
  onMount?: boolean;
  as?: ElementType;
  className?: string;
  duration?: number;
}) {
  const [on, setOn] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!mounted) {
      setMounted(true);
      if (!onMount) return;
    }
    setOn(true);
    const t = setTimeout(() => setOn(false), duration);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return (
    <Tag className={`glitch ${on ? 'glitching' : ''} ${className}`} data-text={text}>
      {text}
    </Tag>
  );
}

/** Animates a number up to its target value. */
export function useCountUp(target: number | undefined, ms = 900) {
  const [value, setValue] = useState(target ?? 0);
  useEffect(() => {
    if (target == null) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = value;
    if (reduce || from === target) return setValue(target);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, ms]);
  return value;
}
