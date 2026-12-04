// Adapted from solvedStats in extension/src/shared/solved.ts: the input is the account's `solved` rows
// (one per site + problem, which the table's primary key already guarantees), and it adds totals and
// the average deepest hint level.
import { normalizeLanguage, type Site } from './format';

export interface StatRow {
  site: string;
  language: string;
  hintsUsed: number;
  maxLevel: number;
  unaided: boolean;
}

export interface LanguageSummary {
  language: string; // normalised when known ("python"), else as recorded ('' = not recorded)
  solved: number;
  unaided: number;
  hintsPerProblem: number;
  avgMaxLevel: number;
}

export interface Summary {
  counts: Record<Site, number>;
  languages: LanguageSummary[]; // most solved first, then by name
  total: number;
  unaidedTotal: number;
}

export function summarise(rows: StatRow[]): Summary {
  const counts: Record<Site, number> = { dojo: 0, leetcode: 0, hackerrank: 0 };
  const langs = new Map<string, { solved: number; unaided: number; hints: number; levels: number }>();
  let unaidedTotal = 0;
  for (const r of rows) {
    if (r.site in counts) counts[r.site as Site] += 1;
    if (r.unaided) unaidedTotal += 1;
    const language = normalizeLanguage(r.language) ?? r.language.trim();
    const l = langs.get(language) ?? { solved: 0, unaided: 0, hints: 0, levels: 0 };
    l.solved += 1;
    l.unaided += r.unaided ? 1 : 0;
    l.hints += r.hintsUsed;
    l.levels += r.maxLevel;
    langs.set(language, l);
  }
  const languages = [...langs.entries()]
    .map(([language, l]) => ({
      language,
      solved: l.solved,
      unaided: l.unaided,
      hintsPerProblem: l.hints / l.solved,
      avgMaxLevel: l.levels / l.solved,
    }))
    .sort((a, b) => b.solved - a.solved || a.language.localeCompare(b.language));
  return { counts, languages, total: rows.length, unaidedTotal };
}
