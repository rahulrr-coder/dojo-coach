// Cold re-solve: a challenge the student needed real help on (hint level 2 or 3)
// comes back later with coaching locked. Stored only in chrome.storage.local.
// Checked while the side panel is open; no alarms or notifications.

import type { ChallengeMemory } from './memory';

export interface ResolveRecord {
  id: string;
  title: string; // so the due list can name the challenge without loading its memory
  dueAt: number;
  status: 'pending' | 'passed' | 'failed';
  firstAttempt: { attempts: number; maxLevelUsed: number };
  retry?: { attempts: number; passedAt?: number }; // test runs made on the cold re-solve
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const RESOLVE_PREFIX = 'dc:resolve:';
export const DEMO_KEY = 'dc:demoMode';
// `VITE_DEMO_MODE=true npm run build` makes demo mode (2 minutes) the default.
export const DEFAULT_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export const resolveKey = (id: string) => `${RESOLVE_PREFIX}${id}`;

export function firstDelay(demo: boolean): number {
  return demo ? 2 * MINUTE : 48 * HOUR;
}

export function retryDelay(demo: boolean): number {
  return demo ? 1 * MINUTE : 24 * HOUR;
}

// ---- Pure logic (easy to test) -------------------------------------------------

export function shouldSchedule(m: ChallengeMemory, existing: ResolveRecord | undefined): boolean {
  return !existing && m.solvedAt !== undefined && m.maxLevelUsed >= 2;
}

export function newRecord(m: ChallengeMemory, demo: boolean): ResolveRecord {
  return {
    id: m.id,
    title: m.title,
    dueAt: (m.solvedAt ?? Date.now()) + firstDelay(demo),
    status: 'pending',
    firstAttempt: { attempts: m.attempts.length, maxLevelUsed: m.maxLevelUsed },
  };
}

// Due now: the coach is locked for this challenge until a test run settles it.
export function isDue(rec: ResolveRecord, now: number): boolean {
  return rec.status !== 'passed' && now >= rec.dueAt;
}

// The student ran the tests on a due challenge. A full pass settles it; anything else
// unlocks the coach and brings the challenge back sooner.
export function applyRun(rec: ResolveRecord, allPassed: boolean, now: number, demo: boolean): ResolveRecord {
  const attempts = (rec.retry?.attempts ?? 0) + 1;
  if (allPassed) return { ...rec, status: 'passed', retry: { attempts, passedAt: now } };
  return { ...rec, status: 'failed', dueAt: now + retryDelay(demo), retry: { attempts } };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function firstTimeText(rec: ResolveRecord): string {
  const { attempts, maxLevelUsed } = rec.firstAttempt;
  return `${plural(attempts, 'attempt')}, hint level ${maxLevelUsed}`;
}

export function retryText(rec: ResolveRecord): string {
  return `${plural(rec.retry?.attempts ?? 0, 'attempt')}, no hints`;
}

export function verdict(rec: ResolveRecord): string {
  const first = rec.firstAttempt.attempts;
  const now = rec.retry?.attempts ?? 0;
  if (rec.status === 'passed') {
    return now <= first
      ? "Solved on your own: you've learned this pattern."
      : 'Solved on your own, with a few more tries. The pattern is sticking.';
  }
  return 'Not quite yet. The coach is back on for this one, and it will return for another try.';
}

export function timeUntil(ms: number): string {
  if (ms <= 0) return 'now';
  const minutes = Math.ceil(ms / MINUTE);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
}

// ---- Storage -------------------------------------------------------------------

export async function saveResolve(rec: ResolveRecord): Promise<void> {
  await chrome.storage.local.set({ [resolveKey(rec.id)]: rec });
}

export async function loadAllResolves(): Promise<Record<string, ResolveRecord>> {
  const all = await chrome.storage.local.get(null);
  const out: Record<string, ResolveRecord> = {};
  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith(RESOLVE_PREFIX)) out[key.slice(RESOLVE_PREFIX.length)] = value as ResolveRecord;
  }
  return out;
}

export async function loadDemoMode(): Promise<boolean> {
  const stored = await chrome.storage.local.get(DEMO_KEY);
  return typeof stored[DEMO_KEY] === 'boolean' ? (stored[DEMO_KEY] as boolean) : DEFAULT_DEMO_MODE;
}

export async function saveDemoMode(on: boolean): Promise<void> {
  await chrome.storage.local.set({ [DEMO_KEY]: on });
}
