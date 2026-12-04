import { describe, expect, it } from 'vitest';
import { summarise, type StatRow } from '../lib/stats';
import { formatDuration, languageLabel, relativeDate } from '../lib/format';

const row = (over: Partial<StatRow> = {}): StatRow => ({ site: 'dojo', language: 'python', hintsUsed: 0, maxLevel: 0, unaided: true, ...over });

describe('summarise', () => {
  it('counts per site and per language, with averages', () => {
    const s = summarise([
      row({ site: 'dojo', language: 'python' }),
      row({ site: 'leetcode', language: 'Python 3', hintsUsed: 3, maxLevel: 2, unaided: false }),
      row({ site: 'leetcode', language: 'cpp', hintsUsed: 1, maxLevel: 1, unaided: false }),
      row({ site: 'hackerrank', language: 'cpp' }),
      row({ site: 'hackerrank', language: 'rust', hintsUsed: 2, maxLevel: 3, unaided: false }),
      row({ site: 'dojo', language: '' }),
    ]);
    expect(s.counts).toEqual({ dojo: 2, leetcode: 2, hackerrank: 2 });
    expect(s.total).toBe(6);
    expect(s.unaidedTotal).toBe(3);
    expect(s.languages).toEqual([
      { language: 'cpp', solved: 2, unaided: 1, hintsPerProblem: 0.5, avgMaxLevel: 0.5 },
      { language: 'python', solved: 2, unaided: 1, hintsPerProblem: 1.5, avgMaxLevel: 1 },
      { language: '', solved: 1, unaided: 1, hintsPerProblem: 0, avgMaxLevel: 0 },
      { language: 'rust', solved: 1, unaided: 0, hintsPerProblem: 2, avgMaxLevel: 3 },
    ]);
  });

  it('is all zeros for no rows', () => {
    expect(summarise([])).toEqual({ counts: { dojo: 0, leetcode: 0, hackerrank: 0 }, languages: [], total: 0, unaidedTotal: 0 });
  });
});

describe('format', () => {
  it('labels known languages and shows others as recorded', () => {
    expect(languageLabel('cpp')).toBe('C++');
    expect(languageLabel('JavaScript (Node.js)')).toBe('JavaScript');
    expect(languageLabel('rust')).toBe('rust');
    expect(languageLabel('')).toBe('Unknown');
  });

  it('formats durations and relative dates', () => {
    expect(formatDuration(40_000)).toBe('40 s');
    expect(formatDuration(65 * 60_000)).toBe('1 h 5 min');
    const now = new Date('2026-12-04T12:00:00Z');
    expect(relativeDate(new Date('2026-12-04T11:59:30Z'), now)).toBe('just now');
    expect(relativeDate(new Date('2026-12-04T09:00:00Z'), now)).toBe('3 h ago');
    expect(relativeDate(new Date('2026-12-02T12:00:00Z'), now)).toBe('2 days ago');
    expect(relativeDate(new Date('2026-11-01T12:00:00Z'), now)).toMatch(/2026/);
  });
});
