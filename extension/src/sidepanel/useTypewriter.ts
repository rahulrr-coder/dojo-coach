import { useCallback, useEffect, useState } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const CHARS = 3;
const TICK_MS = 16;

// Types `text` out 3 chars per 16 ms. `enabled=false` (restored threads) or reduced motion
// shows everything at once. finish() jumps to the end (click to skip).
export function useTypewriter(text: string, enabled = true): [string, boolean, () => void] {
  const instant = !enabled || prefersReducedMotion();
  const [count, setCount] = useState(instant ? text.length : 0);
  const done = instant || count >= text.length;

  useEffect(() => {
    if (instant || count >= text.length) return;
    const id = window.setTimeout(() => setCount((n) => Math.min(text.length, n + CHARS)), TICK_MS);
    return () => window.clearTimeout(id);
  }, [instant, count, text]);

  const finish = useCallback(() => setCount(text.length), [text]);
  return [done ? text : text.slice(0, count), done, finish];
}
