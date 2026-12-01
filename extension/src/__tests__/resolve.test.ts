import { describe, expect, it } from 'vitest';
import { emptyMemory, withHint, withTestRun } from '../shared/memory';
import { applyRun, firstDelay, isDue, newRecord, retryDelay, shouldSchedule, verdict } from '../shared/resolve';

function solved(level: number) {
  let m = emptyMemory({ id: 'a', title: 'Challenge #4: x', language: 'python' }, 0);
  m = withTestRun(m, 1, 15, '', 1000);
  if (level > 0) m = withHint(m, { mode: 'start', level, category: 'approach', message: 'h' }, 1500);
  return withTestRun(m, 15, 15, '', 2000);
}

describe('delays', () => {
  it('uses 48 h / 24 h normally and 2 min / 1 min in demo mode', () => {
    expect(firstDelay(false)).toBe(48 * 3600_000);
    expect(retryDelay(false)).toBe(24 * 3600_000);
    expect(firstDelay(true)).toBe(120_000);
    expect(retryDelay(true)).toBe(60_000);
  });
});

describe('shouldSchedule', () => {
  it('needs a solve with level 2+ help and no record yet', () => {
    expect(shouldSchedule(solved(2), undefined)).toBe(true);
    expect(shouldSchedule(solved(3), undefined)).toBe(true);
    expect(shouldSchedule(solved(1), undefined)).toBe(false);
    expect(shouldSchedule(solved(0), undefined)).toBe(false);
    expect(shouldSchedule(solved(2), newRecord(solved(2), false))).toBe(false);
  });
  it('does not schedule an unsolved challenge', () => {
    const m = withHint(emptyMemory({ id: 'a', title: 't', language: 'python' }), { mode: 'start', level: 3, category: 'approach', message: '' });
    expect(shouldSchedule(m, undefined)).toBe(false);
  });
});

describe('newRecord / isDue', () => {
  it('is due after the delay from the solve time', () => {
    const rec = newRecord(solved(2), true);
    expect(rec.dueAt).toBe(2000 + 120_000);
    expect(rec.firstAttempt).toEqual({ attempts: 2, maxLevelUsed: 2 });
    expect(isDue(rec, rec.dueAt - 1)).toBe(false);
    expect(isDue(rec, rec.dueAt)).toBe(true);
  });
});

describe('applyRun', () => {
  const rec = newRecord(solved(2), true);
  it('a full pass settles it', () => {
    const done = applyRun(rec, true, 500_000, true);
    expect(done.status).toBe('passed');
    expect(done.retry).toEqual({ attempts: 1, passedAt: 500_000 });
    expect(isDue(done, 9e12)).toBe(false);
  });
  it('a failure unlocks the coach and reschedules sooner', () => {
    const failed = applyRun(rec, false, 500_000, true);
    expect(failed.status).toBe('failed');
    expect(failed.dueAt).toBe(560_000);
    expect(isDue(failed, 500_001)).toBe(false);
    expect(isDue(failed, 560_000)).toBe(true);
  });
  it('counts runs across tries and words the verdict', () => {
    const second = applyRun(applyRun(rec, false, 1, true), true, 2, true);
    expect(second.retry?.attempts).toBe(2);
    expect(verdict(applyRun(rec, true, 1, true))).toMatch(/learned this pattern/);
    expect(verdict(applyRun(rec, false, 1, true))).toMatch(/Not quite/);
  });
});
