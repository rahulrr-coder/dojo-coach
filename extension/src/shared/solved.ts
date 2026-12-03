// What the student achieved on a problem, kept in chrome.storage.local only (hard rule 3).
// One record per problem, written the first time it is solved: `dc:solved:<id>`.
// Real numbers only; no points or streaks (out of scope in CLAUDE.md).

import type { ChallengeMemory } from './memory';

export const solvedKey = (id: string) => `dc:solved:${id}`;

export interface SolvedRecord {
  id: string;
  title: string;
  language: string;
  solvedAt: number;
  runs: number; // test runs recorded up to and including the solving one
  hintsUsed: number;
  maxLevel: number; // highest hint level shown (0 = no help)
  timeToSolveMs: number; // from first seeing the problem to solving it
  unaided: boolean; // no hints at all
}

// Null until the memory says the problem is solved.
export function solvedRecord(m: ChallengeMemory): SolvedRecord | null {
  if (!m.solvedAt) return null;
  const runs = m.attempts.filter((a) => a.at <= m.solvedAt!).length;
  const hints = m.hints.filter((h) => h.at <= m.solvedAt!);
  return {
    id: m.id,
    title: m.title,
    language: m.language,
    solvedAt: m.solvedAt,
    runs,
    hintsUsed: hints.length,
    maxLevel: hints.reduce((max, h) => Math.max(max, h.level), 0),
    timeToSolveMs: Math.max(0, m.solvedAt - m.firstSeen),
    unaided: hints.length === 0,
  };
}

// Writes the record once; a later solve of the same problem keeps the first one.
export async function saveSolved(m: ChallengeMemory): Promise<void> {
  const record = solvedRecord(m);
  if (!record) return;
  const key = solvedKey(m.id);
  const stored = await chrome.storage.local.get(key);
  if (!stored[key]) await chrome.storage.local.set({ [key]: record });
}

// "4 min", "1 h 5 min", "40 s".
export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
