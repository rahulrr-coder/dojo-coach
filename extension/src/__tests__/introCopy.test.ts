import { describe, expect, it } from 'vitest';
import { errorLine, introCopy } from '../shared/introCopy';
import type { DojoSnapshot } from '../shared/messages';

const snap = (testResult: DojoSnapshot['testResult']) => ({ testResult }) as DojoSnapshot;
const run = (compilerMessage?: string) => ({
  passed: 3,
  total: 15,
  text: '',
  selectedCase: { hidden: false, input: '', expectedOutput: '', output: '', compilerMessage },
});

describe('introCopy', () => {
  it('finds line numbers', () => {
    expect(errorLine('Main.java:7: error: ; expected')).toBe(7);
    expect(errorLine('error on line 12')).toBe(12);
    expect(errorLine('nothing')).toBeNull();
  });
  it('compile error with a line', () => {
    const c = introCopy(snap(run('Main.java:7: error')), true);
    expect(c.label).toBe('COMPILE ERROR · LINE 7');
    expect(c.title).toBe("So close. It didn't compile yet.");
  });
  it('compile error without a line falls back to the tests label', () => {
    expect(introCopy(snap(run('error: oops')), true).label).toBe('TESTS · 3/15');
  });
  it('wrong output', () => {
    expect(introCopy(snap(run()), true).title).toBe('Not quite yet.');
  });
  it('no run or stale', () => {
    expect(introCopy(snap(null), false)).toMatchObject({ label: '', title: "Stuck? Let's find your next step." });
    expect(introCopy(snap(run()), false).title).toBe("Stuck? Let's find your next step.");
  });
});
