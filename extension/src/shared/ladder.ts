// The thinking ladder (v3 start mode): understand -> brute force -> optimise -> plan -> build.
// A phase opens only when the student has shown the previous one in their own words: the backend
// sets `phase_done` when the reply shows it, and only then does the extension move forward.
// Pure rules live here so they can be tested.

import type { Thread } from './thread';

export const PHASES = ['understand', 'brute_force', 'optimise', 'plan', 'build'] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABELS: Record<Phase, string> = {
  understand: 'Understand',
  brute_force: 'Brute force',
  optimise: 'Optimise',
  plan: 'Plan',
  build: 'Build',
};

// The main button in start mode follows the phase.
export const PHASE_BUTTONS: Record<Phase, string> = {
  understand: 'Help me understand',
  brute_force: 'Help with a brute force',
  optimise: 'Help me make it faster',
  plan: 'Help me plan',
  build: 'Help me build it',
};

export const PHASE_PLACEHOLDERS: Record<Phase, string> = {
  understand: 'Say the problem in your own words',
  brute_force: 'Describe the slowest way that works',
  optimise: 'What does your brute force repeat?',
  plan: 'List the steps',
  build: 'Which part are you stuck writing?',
};

// Fixed copy from the extension (not the model), shown when a phase is completed.
export const PHASE_TOASTS: Record<Exclude<Phase, 'build'>, string> = {
  understand: "You've got the problem. Now, the simplest way to solve it?",
  brute_force: 'Brute force ✓ A correct slow answer is a real answer. Can we make it faster?',
  optimise: "Faster idea ✓ Let's plan the steps.",
  plan: 'Plan ✓ Your turn to build it.',
};
export const ALREADY_TOAST = 'You already have this ✓';

export const LAST_HINT_NOTE = "Tell me what you think, and I'll check it.";

export const isPhase = (x: unknown): x is Phase => typeof x === 'string' && (PHASES as readonly string[]).includes(x);

export function nextPhase(p: Phase): Phase | null {
  const i = PHASES.indexOf(p);
  return i >= 0 && i < PHASES.length - 1 ? PHASES[i + 1] : null;
}

// Old saved threads have no phase: they read as `understand` with nothing done.
export const phaseOf = (t: Thread | null | undefined): Phase => (t && isPhase(t.phase) ? t.phase : 'understand');
export const doneOf = (t: Thread | null | undefined): Phase[] =>
  Array.isArray(t?.done) ? t!.done!.filter(isPhase) : [];

// The ladder part of a thread (carried over when a thread of the other mode takes its place).
export function ladderOf(t: Thread | null | undefined): { phase: Phase; done: Phase[] } | null {
  return t && (t.phase || t.done) ? { phase: phaseOf(t), done: doneOf(t) } : null;
}

// The reply showed the requested phase: mark it done and open the next one. `level: 0` means
// "nothing shown yet in this phase", so the next "Bigger hint" is that phase's level 1.
// Build has no next phase (the next step is running the tests), so it never advances.
export function advance(t: Thread): Thread {
  const phase = phaseOf(t);
  const next = nextPhase(phase);
  if (t.mode !== 'start' || !next) return t;
  const done = doneOf(t);
  return { ...t, phase: next, done: done.includes(phase) ? done : [...done, phase], level: 0 };
}

// Whether a reply moves the ladder: only a real `phase_done: true` in start mode, never in build.
export function shouldAdvance(t: Thread, res: { phase_done?: boolean }): boolean {
  return t.mode === 'start' && res.phase_done === true && phaseOf(t) !== 'build';
}

// "Understand ✓ · Brute force ✓", for the win screen. '' when the student never used the ladder.
export function thinkingPath(done: Phase[]): string {
  return PHASES.filter((p) => done.includes(p))
    .map((p) => `${PHASE_LABELS[p]} ✓`)
    .join(' · ');
}

export type StepState = 'done' | 'current' | 'later';
export function stepState(p: Phase, current: Phase, done: Phase[]): StepState {
  if (done.includes(p)) return 'done';
  return p === current ? 'current' : 'later';
}
