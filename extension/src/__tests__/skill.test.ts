import { describe, expect, it } from 'vitest';
import { allPassed, DEFAULT_SKILL, isFailing, showWin, skillFor } from '../shared/skill';
import { withTestRun } from '../shared/memory';
import type { ChallengeMemory, HintRecord } from '../shared/memory';

const hint = (h: Partial<HintRecord>): HintRecord => ({ at: 0, mode: 'debug', level: 1, category: 'logic', message: '', ...h });
const mem = (hints: HintRecord[] = [], attempts: ChallengeMemory['attempts'] = []): ChallengeMemory => ({
  id: 'x', title: 't', language: 'java', firstSeen: 0, maxLevelUsed: 0, attempts, hints, replies: [],
});
const run = (passed: number, total: number, checksFailed = '') => ({ passed, total, text: '', checksFailed, selectedCase: null });
const att = (passed: number, total: number) => ({ at: 0, passed, total, codeSnippet: '' });

describe('skillFor', () => {
  it.each([
    ['syntax', 'Reading a compiler error and finding the line'],
    ['runtime', 'Reading a runtime error'],
    ['logic', 'Tracing your logic against a test'],
    ['edge_case', 'Thinking about edge cases'],
    ['efficiency', 'Making it fast enough'],
    ['constraint_violation', "Working within the problem's rules"],
  ])('debug category %s', (category, text) => {
    expect(skillFor(mem([hint({ category })]))).toBe(text);
  });
  it('uses the most recent debug hint', () => {
    expect(skillFor(mem([hint({ category: 'syntax' }), hint({ category: 'logic' })]))).toBe('Tracing your logic against a test');
  });
  it('falls back to the latest start stage', () => {
    expect(skillFor(mem([hint({ mode: 'start', category: 'approach', stage: 'match' })]))).toBe('Spotting the pattern');
  });
  it('defaults', () => {
    expect(skillFor(mem())).toBe(DEFAULT_SKILL);
    expect(skillFor(null)).toBe(DEFAULT_SKILL);
  });
});

describe('showWin', () => {
  it('needs a full pass', () => {
    expect(allPassed(run(15, 15))).toBe(true);
    expect(allPassed(run(14, 15))).toBe(false);
    expect(showWin(run(14, 15), mem([hint({})]))).toBe(false);
  });
  it('shows for any seen run, first-try pass included', () => {
    expect(showWin(run(15, 15), mem())).toBe(false);
    expect(showWin(run(15, 15), mem([hint({})]))).toBe(true);
    expect(showWin(run(15, 15), mem([], [att(3, 15), att(15, 15)]))).toBe(true);
    expect(showWin(run(15, 15), mem([], [att(15, 15)]))).toBe(true);
  });
});

describe('required checks (banned functions)', () => {
  const banned = run(15, 15, "Your code didn't pass all the required checks");
  it('15/15 with a failed check is not solved and still failing', () => {
    expect(allPassed(banned)).toBe(false);
    expect(isFailing(banned)).toBe(true);
    expect(isFailing(run(15, 15))).toBe(false);
  });
  it('no win screen for a failed check', () => {
    expect(showWin(banned, mem([hint({ level: 2 })]))).toBe(false);
  });
  it('memory does not mark it solved', () => {
    const m = withTestRun(mem(), 15, 15, '', 1, true);
    expect(m.solvedAt).toBeUndefined();
    expect(m.attempts[0].checksFailed).toBe(true);
    expect(withTestRun(m, 15, 15, '', 2).solvedAt).toBe(2);
  });
});
