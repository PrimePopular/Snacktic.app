import { useEffect, useRef, useState } from 'react';

/**
 * Makes a number count up (or down) to its new value instead of jumping, so a change is seen. The first value shows at once.
 * Also reports whether it just went up, so the caller can add a small pop. Honours "reduce motion".
 */
export function useCountUp(target: number | null, ms = 700): { value: number; rose: boolean } {
  const [value, setValue] = useState(target ?? 0);
  const [rose, setRose] = useState(false);
  const from = useRef<number | null>(target);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (target === null) {
      from.current = null;
      return;
    }
    const start = from.current;
    if (start === target) return;
    if (start === null) {
      // The first value of a visit shows at once; only later changes count up.
      from.current = target;
      setValue(target);
      return;
    }
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || Math.abs(target - start) < 1) {
      from.current = target;
      setValue(target);
      return;
    }
    setRose(target > start);
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(start + (target - start) * eased);
      from.current = next;
      setValue(next);
      if (t < 1) frame.current = requestAnimationFrame(step);
      else {
        from.current = target;
        window.setTimeout(() => setRose(false), 350);
      }
    };
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    };
  }, [target, ms]);

  return { value, rose };
}
