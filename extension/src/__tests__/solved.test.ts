import { describe, expect, it } from 'vitest';
import { formatDuration, solvedRecord } from '../shared/solved';
import { emptyMemory, withHint, withTestRun } from '../shared/memory';

const ref = { id: 'c1', title: 'Peak index', language: 'python' };

describe('solved record', () => {
  it('is null until solved', () => {
    expect(solvedRecord(withTestRun(emptyMemory(ref, 0), 2, 15, '', 1000))).toBeNull();
  });
  it('counts runs and hints up to the solve, and the time taken', () => {
    let m = withTestRun(emptyMemory(ref, 0), 2, 15, '', 60_000);
    m = withHint(m, { mode: 'debug', level: 2, category: 'logic', message: 'm' }, 70_000);
    m = withTestRun(m, 15, 15, '', 240_000);
    m = withHint(m, { mode: 'start', level: 3, category: 'approach', message: 'later' }, 300_000);
    expect(solvedRecord(m)).toEqual({
      site: 'dojo', id: 'c1', title: 'Peak index', language: 'python', solvedAt: 240_000,
      runs: 2, hintsUsed: 1, maxLevel: 2, timeToSolveMs: 240_000, unaided: false,
    });
  });
  it('a failed required check is not a solve', () => {
    expect(solvedRecord(withTestRun(emptyMemory(ref, 0), 15, 15, '', 1000, true))).toBeNull();
  });
  it('formats durations', () => {
    expect(formatDuration(40_000)).toBe('40 s');
    expect(formatDuration(240_000)).toBe('4 min');
    expect(formatDuration(65 * 60_000)).toBe('1 h 5 min');
  });
});
