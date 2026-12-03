import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './useTypewriter';

const STEP_MS = 280; // one line per 280 ms while waiting
const CATCH_UP_MS = 80; // once the reply is in, the rest at 80 ms each
const CHECK_MS = 300;

// Terminal-style log of real facts. `done` flips true when the reply has arrived.
// Collapses to "▸ thought for X.Xs · N steps" (click to expand).
export function ThinkingLog({ steps, done, seconds }: { steps: string[]; done: boolean; seconds: number }) {
  const reduced = prefersReducedMotion();
  const [shown, setShown] = useState(reduced ? steps.length : 0);
  const [checked, setChecked] = useState(reduced && done);
  const [collapsed, setCollapsed] = useState(reduced && done);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (shown < steps.length) {
      const id = window.setTimeout(() => setShown((n) => n + 1), done ? CATCH_UP_MS : STEP_MS);
      return () => window.clearTimeout(id);
    }
    if (done && !checked) {
      setChecked(true);
      return;
    }
    if (done && checked && !collapsed) {
      const id = window.setTimeout(() => setCollapsed(true), reduced ? 0 : CHECK_MS);
      return () => window.clearTimeout(id);
    }
  }, [shown, steps.length, done, checked, collapsed, reduced]);

  if (collapsed && !open) {
    return (
      <button type="button" className="think-summary" onClick={() => setOpen(true)}>
        ▸ thought for {seconds.toFixed(1)}s · {steps.length} {steps.length === 1 ? 'step' : 'steps'}
      </button>
    );
  }

  return (
    <div className="think-log" role="status" aria-live="polite" aria-label="What the coach is looking at">
      <div className="think-head">$ coach think</div>
      {steps.slice(0, shown).map((s, i) => (
        <div key={i} className="think-line">
          › {s}
        </div>
      ))}
      {checked && <div className="think-line think-ok">✓ checked: no code in the reply</div>}
      {!done && <span className="think-caret" aria-hidden="true" />}
      {collapsed && open && (
        <button type="button" className="think-summary" onClick={() => setOpen(false)}>
          ▾ hide
        </button>
      )}
    </div>
  );
}
