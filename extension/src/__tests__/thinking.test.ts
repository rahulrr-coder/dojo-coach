import { describe, expect, it } from 'vitest';
import { thinkingSteps } from '../shared/thinking';
import type { DojoSnapshot } from '../shared/messages';
import type { ChallengeMemory } from '../shared/memory';

const caseOf = (o: Partial<{ hidden: boolean; expectedOutput: string; output: string; compilerMessage: string }>) => ({
  hidden: false, input: '', expectedOutput: '', output: '', ...o,
});
const snap = (over: Partial<DojoSnapshot> = {}, selectedCase: ReturnType<typeof caseOf> | null = null): DojoSnapshot =>
  ({
    challenge: { label: 'Challenge #4' },
    code: 'int x;\nint y;',
    attempt: { edited: true, unlocked: true },
    openedHints: [],
    testResult: selectedCase ? { passed: 3, total: 15, text: '', selectedCase } : null,
    ...over,
  }) as unknown as DojoSnapshot;
const mem = (n: number) => ({ hints: Array.from({ length: n }) }) as unknown as ChallengeMemory;

describe('thinkingSteps', () => {
  it('compile error with a line', () => {
    const s = thinkingSteps(snap({}, caseOf({ compilerMessage: 'Main.java:7: error: \';\' expected\n  int x' })), 'debug', null);
    expect(s[0]).toBe("compiler  Main.java:7: error: ';' expected");
    expect(s[1]).toBe('line  7');
    expect(s[s.length - 1]).toBe('plan  point at the spot, not the fix');
  });
  it('wrong visible output', () => {
    const s = thinkingSteps(snap({}, caseOf({ expectedOutput: '42', output: '41' })), 'debug', null);
    expect(s[0]).toBe('test  expected "42" · got "41"');
  });
  it('hidden failing case', () => {
    const s = thinkingSteps(snap({}, caseOf({ hidden: true })), 'debug', null);
    expect(s[0]).toBe('failing test is hidden · reasoning from your code');
  });
  it('start mode with empty code', () => {
    const s = thinkingSteps(snap({ code: '' }), 'start', null);
    expect(s).toEqual(['problem  Challenge #4', 'code  empty · starting from the problem', 'plan  point at the spot, not the fix']);
  });
  it('start mode counts lines and mentions hints', () => {
    const s = thinkingSteps(snap({ openedHints: ['a', 'b'] }), 'start', mem(1));
    expect(s).toContain('code  2 lines');
    expect(s).toContain('dojo hints you opened  2');
    expect(s).toContain('earlier hints  1 · building on them');
  });
  it('caps at 5 and keeps the plan line last', () => {
    const s = thinkingSteps(snap({ openedHints: ['a'] }, caseOf({ compilerMessage: 'A.java:3: bad' })), 'debug', mem(2));
    expect(s.length).toBeLessThanOrEqual(5);
    expect(s[s.length - 1]).toMatch(/^plan/);
  });
});
