// What the student achieved on a problem, kept in chrome.storage.local only (hard rule 3).
// One record per problem, written the first time it is solved: `dc:solved:<id>`.
// Real numbers only; no points or streaks (out of scope in CLAUDE.md).

import type { ChallengeMemory } from './memory';
import { isSite, siteFromKey, type Site } from './site';

export const solvedKey = (id: string) => `dc:solved:${id}`;

export interface SolvedRecord {
  site: Site; // v3; records saved before v3 have none and read as 'dojo'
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
    site: siteFromKey(m.id),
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

const SOLVED_PREFIX = 'dc:solved:';

// Every saved solve, oldest first. `site` is filled in for old records (from the key, else 'dojo').
export function solvedRecordsFrom(all: Record<string, unknown>): SolvedRecord[] {
  return Object.entries(all)
    .filter(([key, value]) => key.startsWith(SOLVED_PREFIX) && value && typeof value === 'object')
    .map(([key, value]) => {
      const r = value as SolvedRecord;
      return { ...r, site: isSite(r.site) ? r.site : siteFromKey(key.slice(SOLVED_PREFIX.length)) };
    })
    .sort((a, b) => a.solvedAt - b.solvedAt);
}

export type SolvedCounts = Record<Site, number>;

// "Problems solved: Dojo n · LeetCode n · HackerRank n" (the profile screen).
export function countSolved(records: SolvedRecord[]): SolvedCounts {
  const counts: SolvedCounts = { dojo: 0, leetcode: 0, hackerrank: 0 };
  for (const r of records) counts[r.site] += 1;
  return counts;
}

export async function loadSolvedRecords(): Promise<SolvedRecord[]> {
  return solvedRecordsFrom(await chrome.storage.local.get(null));
}

// Reads every `dc:solved:*` key and returns the per-site counts.
export async function solvedCounts(): Promise<SolvedCounts> {
  return countSolved(await loadSolvedRecords());
}
