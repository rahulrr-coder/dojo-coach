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

// One solve, wherever it was recorded (this device or the account): enough to count and summarise.
export interface SolveSummary {
  site: Site;
  problemId: string;
  language: string;
  hintsUsed: number;
  unaided: boolean;
}

export interface LanguageStats {
  language: string; // as recorded, e.g. "python"
  solved: number;
  unaided: number; // solved with no hints at all
  hints: number; // hints used across those solves
}

export interface SolvedStats {
  counts: SolvedCounts;
  languages: LanguageStats[]; // most solved first
}

// Local records and the account's rows together, one entry per (site, problem). A local record wins.
export function solvedStats(local: SolvedRecord[], remote: SolveSummary[]): SolvedStats {
  const byKey = new Map<string, SolveSummary>();
  for (const r of remote) byKey.set(`${r.site}|${r.problemId}`, r);
  for (const r of local)
    byKey.set(`${r.site}|${r.id}`, { site: r.site, problemId: r.id, language: r.language, hintsUsed: r.hintsUsed, unaided: r.unaided });
  const counts: SolvedCounts = { dojo: 0, leetcode: 0, hackerrank: 0 };
  const langs = new Map<string, LanguageStats>();
  for (const s of byKey.values()) {
    if (s.site in counts) counts[s.site] += 1;
    const language = s.language || 'unknown';
    const l = langs.get(language) ?? { language, solved: 0, unaided: 0, hints: 0 };
    l.solved += 1;
    l.unaided += s.unaided ? 1 : 0;
    l.hints += s.hintsUsed;
    langs.set(language, l);
  }
  return { counts, languages: [...langs.values()].sort((a, b) => b.solved - a.solved || a.language.localeCompare(b.language)) };
}
