import { describe, expect, it } from 'vitest';
import { buildProbeReport } from '../content/probe';
import type { DojoSnapshot } from '../shared/messages';

const snap = (over: Partial<DojoSnapshot> = {}): DojoSnapshot => ({
  build: 'x',
  site: 'leetcode',
  url: 'https://leetcode.com/problems/two-sum/',
  challengeKey: 'leetcode:two-sum',
  challenge: { id: 'leetcode:two-sum', label: '1. Two Sum', title: '1. Two Sum', statement: 'SECRET STATEMENT TEXT', inputFormat: '', outputFormat: '', constraints: '2 <= n', examples: '' },
  code: 'SECRET CODE\nline2',
  language: 'python',
  testResult: { passed: 0, total: 1, text: 'Wrong Answer', selectedCase: null },
  attempt: { edited: true, unlocked: true },
  openedHints: ['h'],
  updatedAt: 1,
  ...over,
});

describe('probe report', () => {
  it('summarises what the adapter found, with NO where it found nothing', () => {
    const r = buildProbeReport({
      site: 'leetcode',
      practice: true,
      snapshot: snap(),
      monacoLanguage: 'python',
      pageLanguage: 'Python3',
      run: { running: false, score: '0/1' },
      regions: { problem: document_like(), code: null, tests: null },
    });
    expect(r).toMatchObject({
      'practice page?': 'yes',
      'challenge id': 'leetcode:two-sum',
      'statement chars': 21,
      'examples found?': 'NO',
      'constraints found?': 'yes',
      'hints opened': 1,
      'code lines': 2,
      'language (normalised)': 'Python',
      'test result': '0/1 · Wrong Answer',
      'visible case?': 'NO',
      'region: problem': 'yes',
      'region: code': 'NO',
    });
  });

  it('never includes the code or the statement text', () => {
    const r = buildProbeReport({ site: 'leetcode', practice: true, snapshot: snap(), monacoLanguage: null, pageLanguage: null, run: null, regions: null });
    expect(JSON.stringify(r)).not.toContain('SECRET');
    expect(r['language (normalised)']).toBe('unsupported');
  });

  it('reads nothing off a practice page', () => {
    expect(buildProbeReport({ site: 'leetcode', practice: false, snapshot: null, monacoLanguage: null, pageLanguage: null, run: null, regions: null })).toEqual({
      site: 'leetcode',
      'practice page?': 'NO',
    });
  });
});

function document_like(): Element {
  return {} as Element;
}
