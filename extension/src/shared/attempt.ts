// "Try it first": the coach stays off until the student has written something of their
// own AND run the tests with it. Pure logic; the content script keeps one state per
// problem and language, and saves only `starter` and `unlocked` (hard rule 3: local only).

import type { Language } from './language';

// Wait this long after a problem appears before taking the editor's text as the
// starter code, so the previous problem's code isn't picked up while Dojo swaps it.
export const STARTER_DELAY_MS = 1500;

export const attemptKey = (challengeId: string, language: Language) => `dc:attempt:${challengeId}:${language}`;

export interface AttemptState {
  starter: string | null; // normalised starter code; null until taken
  unlocked: boolean; // tests were run on the student's own code (stays true)
  firstSeen: number | null; // null until the first observation of this page load
  lastScore: string; // last "passed/total" seen
  runningEdited: boolean | null; // set while Dojo runs the tests: was it own code?
  runs: number; // test runs finished since the page loaded
}

export interface Observation {
  code: string | null;
  language: Language;
  running: boolean; // Dojo shows "0/0" while the tests run
  score: string; // "passed/total", '' when no result is on the page
  now: number;
}

// Comments and whitespace don't count as writing code.
export function normalizeCode(code: string, language: Language): string {
  const comments = language === 'python' ? /#.*$/gm : /\/\*[\s\S]*?\*\/|\/\/.*$/gm;
  return code.replace(comments, '').replace(/\s+/g, '');
}

export function isEdited(state: AttemptState | undefined, code: string | null, language: Language): boolean {
  if (!state || state.starter === null || code === null) return false;
  return normalizeCode(code, language) !== state.starter;
}

export function fromSaved(value: unknown): AttemptState {
  const v = value as Partial<AttemptState> | null | undefined;
  return {
    starter: typeof v?.starter === 'string' ? v.starter : null,
    unlocked: v?.unlocked === true,
    firstSeen: null,
    lastScore: '',
    runningEdited: null,
    runs: 0,
  };
}

export function observe(state: AttemptState, o: Observation): AttemptState {
  const next = { ...state };
  const first = next.firstSeen === null;
  next.firstSeen ??= o.now;
  if (next.starter === null && o.code !== null && o.now - next.firstSeen >= STARTER_DELAY_MS) {
    next.starter = normalizeCode(o.code, o.language);
  }
  const edited = isEdited(next, o.code, o.language);
  if (o.running) {
    next.runningEdited ??= edited;
    return next;
  }
  // A result already on the page when we start watching is not a new run.
  const ran = !first && !!o.score && (next.runningEdited !== null || o.score !== next.lastScore);
  if (ran) {
    next.runs += 1;
    if (next.runningEdited ?? edited) next.unlocked = true;
    next.runningEdited = null;
  }
  if (o.score) next.lastScore = o.score;
  return next;
}
