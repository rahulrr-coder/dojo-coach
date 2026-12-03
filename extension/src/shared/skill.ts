// What the student got better at, and whether to show the win screen. Pure, so it can be tested.
import type { ChallengeMemory } from './memory';
import type { TestResult } from './messages';

const BY_CATEGORY: Record<string, string> = {
  syntax: 'Reading a compiler error and finding the line',
  runtime: 'Reading a runtime error',
  logic: 'Tracing your logic against a test',
  edge_case: 'Thinking about edge cases',
  efficiency: 'Making it fast enough',
  constraint_violation: "Working within the problem's rules",
};

const BY_STAGE: Record<string, string> = {
  understand: 'Understanding the problem first',
  match: 'Spotting the pattern',
  plan: 'Planning before coding',
  implement: 'Turning a plan into code',
  review: 'Debugging your own code',
  evaluate: 'Checking time and space',
};

export const DEFAULT_SKILL = 'Solving it on your own';

export function skillFor(memory: ChallengeMemory | null): string {
  const hints = memory?.hints ?? [];
  const debug = [...hints].reverse().find((h) => h.mode === 'debug' && BY_CATEGORY[h.category]);
  if (debug) return BY_CATEGORY[debug.category];
  const start = [...hints].reverse().find((h) => h.mode === 'start' && h.stage && BY_STAGE[h.stage]);
  if (start?.stage) return BY_STAGE[start.stage];
  return DEFAULT_SKILL;
}

// Solved = every test passes AND Dojo's required checks (banned functions etc.) pass.
export function allPassed(result: TestResult | null | undefined): boolean {
  return !!result && result.total > 0 && result.passed === result.total && !result.checksFailed;
}

// A run that still needs work: a failing test, or a failed required check.
export function isFailing(result: TestResult | null | undefined): boolean {
  return !!result && (result.passed < result.total || !!result.checksFailed);
}

// Win screen: the latest run passes everything and the student needed some help
// or had at least one failing run first.
export function showWin(result: TestResult | null | undefined, memory: ChallengeMemory | null): boolean {
  if (!allPassed(result) || !memory) return false;
  const failedBefore = memory.attempts.some((a) => a.total > 0 && (a.passed < a.total || !!a.checksFailed));
  return memory.hints.length > 0 || failedBefore;
}
