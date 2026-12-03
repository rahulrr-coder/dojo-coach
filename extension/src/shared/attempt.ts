// "Try it first": the coach stays off until the student has written something of their
// own AND run the tests with it. Pure logic; the content script keeps one state per
// problem and language, and saves only `starter` and `unlocked` (hard rule 3: local only).

import type { Language } from './language';

// The editor's text must stay the same for this long before it is taken as the starter
// code, so an empty editor or the previous problem's code isn't picked up while Dojo loads.
export const STARTER_DELAY_MS = 1500;

// "v2" key: older builds could save a wrong starter (an empty editor) or an unlock for good.
export const ATTEMPT_PREFIX = 'dc:try2:';
export const attemptKey = (challengeId: string, language: Language) => `${ATTEMPT_PREFIX}${challengeId}:${language}`;

export interface AttemptState {
  starter: string | null; // normalised starter code; null until taken
  unlocked: boolean; // tests were run on the student's own code (stays true)
  firstSeen: number | null; // null until the first observation of this page load
  pending: { code: string; since: number } | null; // starter candidate, waiting to stay unchanged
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

// The coach opens only while the student's own code is in the editor and they have run
// their own code at least once. Resetting to the starter code locks it again.
export function isUnlocked(state: AttemptState | undefined, code: string | null, language: Language): boolean {
  return !!state?.unlocked && isEdited(state, code, language);
}

export function fromSaved(value: unknown): AttemptState {
  const v = value as Partial<AttemptState> | null | undefined;
  return {
    starter: typeof v?.starter === 'string' ? v.starter : null,
    unlocked: v?.unlocked === true,
    firstSeen: null,
    pending: null,
    lastScore: '',
    runningEdited: null,
    runs: 0,
  };
}

export function observe(state: AttemptState, o: Observation): AttemptState {
  const next = { ...state };
  const first = next.firstSeen === null;
  next.firstSeen ??= o.now;
  if (next.starter === null && o.code !== null) {
    const norm = normalizeCode(o.code, o.language);
    if (!norm) next.pending = null; // an empty editor is never the starter
    else if (next.pending?.code !== norm) next.pending = { code: norm, since: o.now };
    else if (o.now - next.pending.since >= STARTER_DELAY_MS) {
      next.starter = norm;
      next.pending = null;
    }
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
