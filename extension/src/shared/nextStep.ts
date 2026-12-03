// Small pure rules behind the "next step" UX, kept here so they can be tested.

import type { DojoSnapshot } from './messages';
import { ladderOf } from './ladder';
import type { Thread } from './thread';

export const MAX_LEVEL = 3;

// Identifies one failure: the score plus what Dojo printed for the shown case.
// The same failure asked about twice continues the conversation instead of restarting it.
export function failureSignature(snapshot: DojoSnapshot): string {
  const r = snapshot.testResult;
  if (!r) return '';
  const c = r.selectedCase;
  const shown = c && !c.hidden ? (c.compilerMessage || c.output || '').trim().slice(0, 300) : '';
  return `${r.passed}/${r.total}${r.checksFailed ? '!' : ''}|${shown}`;
}

const squash = (code: string | null) => (code ?? '').replace(/\s+/g, ' ').trim();

// True when the student edited the code after the run that produced this result,
// so diagnosing that result would talk about code that no longer exists.
export function isStale(codeAtRun: string | null | undefined, currentCode: string | null): boolean {
  if (codeAtRun === undefined || codeAtRun === null || currentCode === null) return false;
  return squash(codeAtRun) !== squash(currentCode);
}

// What a click on "Get a hint" / "Why did it fail?" / "Bigger hint" should ask for. Clicking the
// same button again on the same problem or failure goes one level deeper; null = nothing left.
// v3: in start mode the level is the depth INSIDE the current thinking-ladder phase, so a bigger
// hint never changes the phase (only a reply with `phase_done` does, see ladder.advance). The
// ladder (phase + completed phases) is carried over when a thread of the other mode takes over.
export function nextFor(current: Thread | null, mode: 'start' | 'debug', failure = ''): Thread | null {
  const endpoint = mode === 'start' ? '/coach' : '/diagnose';
  const same = !!current && current.mode === mode && (mode === 'start' || current.failure === failure);
  if (!same) return { endpoint, mode, level: 1, ...(mode === 'debug' ? { failure } : {}), ...ladderOf(current) };
  if (current!.level >= MAX_LEVEL) return null;
  return { ...current!, level: current!.level + 1 };
}
