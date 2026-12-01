import { describe, expect, it } from 'vitest';
import {
  attemptTrail,
  buildHistorySummary,
  emptyMemory,
  MAX_ATTEMPTS,
  withHint,
  withReply,
  withTestRun,
} from '../shared/memory';

const base = () => emptyMemory({ id: 'a', title: 'Challenge #4: Square root.', language: 'python' }, 0);

describe('withTestRun', () => {
  it('records a run only when passed/total changed', () => {
    let m = withTestRun(base(), 1, 15, 'code', 1);
    const same = withTestRun(m, 1, 15, 'code', 2);
    expect(same).toBe(m);
    m = withTestRun(m, 12, 15, 'code2', 3);
    expect(m.attempts.map((a) => `${a.passed}/${a.total}`)).toEqual(['1/15', '12/15']);
  });
  it('sets solvedAt on the first full pass and keeps the last 10', () => {
    let m = base();
    for (let i = 0; i < 14; i++) m = withTestRun(m, i, 15, '', i);
    expect(m.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(m.solvedAt).toBeUndefined();
    m = withTestRun(m, 15, 15, '', 100);
    expect(m.solvedAt).toBe(100);
  });
  it('truncates the code snippet', () => {
    expect(withTestRun(base(), 0, 1, 'x'.repeat(5000)).attempts[0].codeSnippet).toHaveLength(1500);
  });
});

describe('withHint / withReply', () => {
  it('tracks the highest level and tags the last attempt on debug hints', () => {
    let m = withTestRun(base(), 1, 15, '');
    m = withHint(m, { mode: 'start', level: 1, category: 'approach', message: 'm' });
    m = withHint(m, { mode: 'debug', level: 3, category: 'logic', message: 'm' });
    expect(m.maxLevelUsed).toBe(3);
    expect(m.attempts[0].category).toBe('logic');
    expect(withReply(m, 'hi').replies[0].text).toBe('hi');
  });
});

describe('buildHistorySummary', () => {
  it('is empty without memory', () => {
    expect(buildHistorySummary(null)).toBe('');
    expect(buildHistorySummary(base())).toBe('');
  });
  it('lists attempts, hints and the last reply', () => {
    let m = withTestRun(base(), 1, 15, '');
    m = withTestRun(m, 12, 15, '');
    m = withHint(m, { mode: 'start', level: 1, category: 'approach', message: 'notice how squares grow' });
    m = withHint(m, { mode: 'debug', level: 2, category: 'edge_case', message: 'same element used twice' });
    m = withReply(m, "I'll try every number");
    const s = buildHistorySummary(m);
    expect(s).toContain('Attempts: 1/15 → 12/15');
    expect(s).toContain('L1 approach: "notice how squares grow"');
    expect(s).toContain('L2 debug edge_case: "same element used twice"');
    expect(s).toContain(`Student said: "I'll try every number"`);
  });
  it('stays within 800 characters', () => {
    let m = base();
    for (let i = 0; i < 20; i++) {
      m = withHint(m, { mode: 'debug', level: 2, category: 'logic', message: 'word '.repeat(60) });
      m = withTestRun(m, i, 99, '');
    }
    m = withReply(m, 'y'.repeat(2000));
    expect(buildHistorySummary(m).length).toBeLessThanOrEqual(800);
  });
});

describe('stage in the summary', () => {
  it('writes "L1 match: ..." and keeps the failure category on debug hints', () => {
    let m = withHint(base(), { mode: 'start', level: 1, category: 'approach', stage: 'match', message: 'notice squares grow' });
    m = withHint(m, { mode: 'debug', level: 2, category: 'logic', stage: 'review', message: 'trace input 8' });
    const s = buildHistorySummary(m);
    expect(s).toContain('L1 match: "notice squares grow"');
    expect(s).toContain('L2 review (logic): "trace input 8"');
    expect(m.hints[0].stage).toBe('match');
  });
});

describe('attemptTrail', () => {
  it('formats the trail', () => {
    const m = withTestRun(withTestRun(base(), 1, 15, ''), 14, 15, '');
    expect(attemptTrail(m)).toBe('Attempts: 1/15 → 14/15');
    expect(attemptTrail(null)).toBe('');
  });
});
