import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './useTypewriter';
import { useSkin } from './useSkin';

const STEP_MS = 280; // one line per 280 ms while waiting
const CATCH_UP_MS = 80; // once the reply is in, the rest at 80 ms each
const CHECK_MS = 300;
const PHASE_MS = 1600; // while waiting on the model, the live line changes this often

// Shown only while the reply is on its way, so the wait feels alive. All true of every request.
export const WAIT_PHASES = [
  'writing a hint for this exact spot',
  'keeping it to one question',
  'checking it gives no code away',
  'almost there',
];

// Terminal-style log of real facts. `done` flips true when the reply has arrived.
// Collapses to "▸ thought for X.Xs · N steps" (click to expand).
export function ThinkingLog({ steps, done, seconds }: { steps: string[]; done: boolean; seconds: number }) {
  const reduced = prefersReducedMotion();
  const skin = useSkin();
  const [shown, setShown] = useState(reduced ? steps.length : 0);
  const [checked, setChecked] = useState(reduced && done);
  const [collapsed, setCollapsed] = useState(reduced && done);
  const [open, setOpen] = useState(false);
  const [elapsed, setElapsed] = useState(0); // tenths of a second while waiting

  // A live clock and a changing status line while the model works. Stops the moment it answers.
  useEffect(() => {
    if (done) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 100)), 100);
    return () => window.clearInterval(id);
  }, [done]);
  const waiting = !done && shown >= steps.length;
  const phase = WAIT_PHASES[Math.min(Math.floor((elapsed * 100) / PHASE_MS), WAIT_PHASES.length - 1)];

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
      <div className="think-head">$ {skin.logPrompt} think</div>
      {steps.slice(0, shown).map((s, i) => (
        <div key={i} className="think-line">
          › {s}
        </div>
      ))}
      {checked && <div className="think-line think-ok">✓ checked: no code in the reply</div>}
      {waiting && (
        <div className="think-wait">
          <span className="think-spinner" aria-hidden="true" />
          <span key={phase} className="think-phase">{phase}</span>
          <span className="think-clock">{(elapsed / 10).toFixed(1)}s</span>
        </div>
      )}
      {!done && !waiting && <span className="think-caret" aria-hidden="true" />}
      {collapsed && open && (
        <button type="button" className="think-summary" onClick={() => setOpen(false)}>
          ▾ hide
        </button>
      )}
    </div>
  );
}
