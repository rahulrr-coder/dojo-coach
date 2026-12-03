// Attempt memory: what the student tried on each challenge, kept ONLY in
// chrome.storage.local (hard rule 3). Only a short text summary ever leaves the
// browser, inside the coaching request. Keep it small: capped lists.

import type { DojoSnapshot } from './messages';
import type { Phase } from './ladder';
import type { Stage } from './umpire';

export type HintMode = 'start' | 'debug';

export interface Attempt {
  at: number;
  passed: number;
  total: number;
  codeSnippet: string; // first SNIPPET_CHARS of the code at that run
  checksFailed?: boolean; // Dojo's required checks failed (e.g. a banned function)
  category?: string; // diagnosis category if one was asked
}

export interface HintRecord {
  at: number;
  mode: HintMode;
  level: number;
  category: string;
  stage?: Stage; // UMPIRE step (absent in hints saved before UMPIRE existed)
  phase?: Phase; // thinking-ladder phase (v3, start mode); absent in older hints
  message: string;
}

export interface ChallengeMemory {
  id: string;
  title: string;
  language: string;
  firstSeen: number;
  solvedAt?: number;
  maxLevelUsed: number; // highest hint level shown (0 = solved with no help)
  attempts: Attempt[];
  hints: HintRecord[];
  replies: Array<{ at: number; text: string }>;
}

// The bits of a challenge needed to create a memory record.
export interface ChallengeRef {
  id: string;
  title: string;
  language: string;
}

export const MAX_ATTEMPTS = 10;
const MAX_HINTS = 20;
const MAX_REPLIES = 20;
const SNIPPET_CHARS = 1500;
const SUMMARY_CHARS = 800;

export const memoryKey = (id: string) => `dc:challenge:${id}`;

export function emptyMemory(ref: ChallengeRef, now = Date.now()): ChallengeMemory {
  return {
    id: ref.id,
    title: ref.title,
    language: ref.language,
    firstSeen: now,
    maxLevelUsed: 0,
    attempts: [],
    hints: [],
    replies: [],
  };
}

// ---- Pure updates (easy to test) ---------------------------------------------

// Returns the same object when this run changes nothing worth recording.
export function withTestRun(
  m: ChallengeMemory,
  passed: number,
  total: number,
  code: string,
  now = Date.now(),
  checksFailed = false,
): ChallengeMemory {
  const last = m.attempts[m.attempts.length - 1];
  if (last && last.passed === passed && last.total === total && !!last.checksFailed === checksFailed) return m;
  const run: Attempt = { at: now, passed, total, codeSnippet: code.slice(0, SNIPPET_CHARS) };
  if (checksFailed) run.checksFailed = true;
  const attempts = [...m.attempts, run];
  return {
    ...m,
    attempts: attempts.slice(-MAX_ATTEMPTS),
    solvedAt: m.solvedAt ?? (total > 0 && passed === total && !checksFailed ? now : undefined),
  };
}

export function withHint(m: ChallengeMemory, hint: Omit<HintRecord, 'at'>, now = Date.now()): ChallengeMemory {
  const attempts = [...m.attempts];
  if (hint.mode === 'debug' && attempts.length > 0) {
    attempts[attempts.length - 1] = { ...attempts[attempts.length - 1], category: hint.category };
  }
  return {
    ...m,
    attempts,
    hints: [...m.hints, { ...hint, at: now }].slice(-MAX_HINTS),
    maxLevelUsed: Math.max(m.maxLevelUsed, hint.level),
  };
}

export function withReply(m: ChallengeMemory, text: string, now = Date.now()): ChallengeMemory {
  return { ...m, replies: [...m.replies, { at: now, text }].slice(-MAX_REPLIES) };
}

// "Attempts: 1/15 → 12/15 → 14/15", or '' before any test run.
export function attemptTrail(m: ChallengeMemory | null): string {
  if (!m || m.attempts.length === 0) return '';
  return `Attempts: ${m.attempts.map((a) => `${a.passed}/${a.total}${a.checksFailed ? ' (check failed)' : ''}`).join(' → ')}`;
}

const clip = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

// Plain text of at most ~800 characters for the backend's `history_summary`, so
// hints build on earlier ones instead of repeating them. Never the full history.
export function buildHistorySummary(m: ChallengeMemory | null): string {
  if (!m) return '';
  const trail = attemptTrail(m);
  const lastReply = m.replies[m.replies.length - 1];
  const reply = lastReply ? `Student said: "${clip(lastReply.text, 120)}".` : '';

  // Drop the oldest hints first until everything fits.
  let hints = m.hints.slice(-6);
  const render = () => {
    const given = hints.map((h) => {
      // "L1 match: ..." for a hint with a stage; debug hints also name the failure category.
      const kind = h.stage
        ? h.mode === 'debug' ? `${h.stage} (${h.category})` : h.stage
        : h.mode === 'start' ? 'approach' : `debug ${h.category}`;
      // v3 start-mode hints say which ladder phase they were in ("brute_force L2 match: ..."), so a
      // hint in one phase doesn't get repeated in another.
      const phase = h.phase && h.mode === 'start' ? `${h.phase} ` : '';
      return `${phase}L${h.level} ${kind}: "${clip(h.message, 80)}"`;
    });
    return [trail ? `${trail}.` : '', given.length ? `Hints already given: ${given.join('; ')}.` : '', reply]
      .filter(Boolean)
      .join(' ');
  };
  let text = render();
  while (text.length > SUMMARY_CHARS && hints.length > 0) {
    hints = hints.slice(1);
    text = render();
  }
  return text.slice(0, SUMMARY_CHARS);
}

// ---- Storage -----------------------------------------------------------------

export async function loadMemory(id: string): Promise<ChallengeMemory | null> {
  const key = memoryKey(id);
  const stored = await chrome.storage.local.get(key);
  return (stored[key] as ChallengeMemory | undefined) ?? null;
}

export async function saveMemory(m: ChallengeMemory): Promise<void> {
  await chrome.storage.local.set({ [memoryKey(m.id)]: m });
}

// Read-modify-write one at a time, so quick successive updates don't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function update(ref: ChallengeRef, change: (m: ChallengeMemory) => ChallengeMemory): Promise<ChallengeMemory> {
  const run = queue.then(async () => {
    const current = (await loadMemory(ref.id)) ?? emptyMemory(ref);
    const next = change(current);
    if (next !== current) await saveMemory(next);
    return next;
  });
  queue = run.catch(() => undefined);
  return run;
}

export function refOf(snapshot: DojoSnapshot): ChallengeRef | null {
  const c = snapshot.challenge;
  return c ? { id: c.id, title: c.title, language: snapshot.language } : null;
}

export function recordTestRun(snapshot: DojoSnapshot): Promise<ChallengeMemory | null> {
  const ref = refOf(snapshot);
  const result = snapshot.testResult;
  if (!ref || !result) return Promise.resolve(null);
  return update(ref, (m) => withTestRun(m, result.passed, result.total, snapshot.code ?? '', Date.now(), !!result.checksFailed));
}

export function recordHint(ref: ChallengeRef, hint: Omit<HintRecord, 'at'>): Promise<ChallengeMemory> {
  return update(ref, (m) => withHint(m, hint));
}

export function recordReply(ref: ChallengeRef, text: string): Promise<ChallengeMemory> {
  return update(ref, (m) => withReply(m, text));
}
