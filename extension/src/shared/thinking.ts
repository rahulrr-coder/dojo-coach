// The "thinking" log shown while the coach works. It lists ONLY facts the extension
// already has (never the model's reasoning, which we don't see): see docs/REDESIGN.md V3.

import type { DojoSnapshot } from './messages';
import type { ChallengeMemory } from './memory';
import { errorLine } from './introCopy';
import { looksLikeError } from './language';

export const MAX_STEPS = 5;

const pad = (label: string, value: string) => `${label}  ${value}`;
const clip = (text: string, n: number) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function thinkingSteps(snapshot: DojoSnapshot, mode: 'start' | 'debug', memory: ChallengeMemory | null): string[] {
  const steps: string[] = [];
  const r = snapshot.testResult;
  const c = r?.selectedCase ?? null;

  if (mode === 'debug' && r && c) {
    const output = c.output ?? '';
    const errorText = c.compilerMessage || (looksLikeError(output) ? output : '');
    if (errorText.trim()) {
      const first = errorText.split('\n').find((l) => l.trim()) ?? '';
      steps.push(pad('compiler', clip(first, 60)));
      const line = errorLine(errorText);
      if (line) steps.push(pad('line', String(line)));
    } else if (c.hidden) {
      steps.push('failing test is hidden · reasoning from your code');
    } else if (c.output.trim() !== c.expectedOutput.trim()) {
      steps.push(pad('test', `expected "${clip(c.expectedOutput, 24)}" · got "${clip(c.output, 24)}"`));
    }
  }

  if (mode === 'start') {
    if (snapshot.challenge) steps.push(pad('problem', snapshot.challenge.label));
    const code = (snapshot.code ?? '').trim();
    steps.push(code ? pad('code', `${code.split('\n').length} lines`) : pad('code', 'empty · starting from the problem'));
  }

  const opened = snapshot.openedHints.length;
  if (opened > 0) steps.push(pad('dojo hints you opened', String(opened)));
  const earlier = memory?.hints.length ?? 0;
  if (earlier > 0) steps.push(pad('earlier hints', `${earlier} · building on them`));

  // Keep the first four facts at most, then always the closing plan line.
  return [...steps.slice(0, MAX_STEPS - 1), pad('plan', 'point at the spot, not the fix')];
}
