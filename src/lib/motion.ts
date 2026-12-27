import { useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Eases a number towards its target so changes are easy to follow. */
export function useAnimatedNumber(target: number, duration = 450): number {
  const [value, setValue] = useState(target);
  const shown = useRef(target);

  useEffect(() => {
    const from = shown.current;
    const show = (v: number) => {
      shown.current = v;
      setValue(v);
    };
    if (from === target) return;
    if (prefersReducedMotion() || document.hidden) {
      show(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      show(t === 1 ? target : from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    // Browsers pause animation frames in background tabs. This makes sure the final value lands.
    const settle = setTimeout(() => show(target), duration + 100);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [target, duration]);

  return value;
}
