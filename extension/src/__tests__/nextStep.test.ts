import { describe, expect, it } from 'vitest';
import { failureSignature, isStale, nextFor } from '../shared/nextStep';
import type { DojoSnapshot } from '../shared/messages';

const snap = (passed: number, total: number, compilerMessage = ''): DojoSnapshot =>
  ({
    testResult: {
      passed,
      total,
      text: '',
      selectedCase: { hidden: false, input: '', expectedOutput: 'x', output: '', compilerMessage },
    },
  }) as unknown as DojoSnapshot;

describe('next step rules', () => {
  it('signature changes with the score or the error, not otherwise', () => {
    expect(failureSignature(snap(0, 15, "';' expected"))).toBe(failureSignature(snap(0, 15, "';' expected")));
    expect(failureSignature(snap(0, 15, "';' expected"))).not.toBe(failureSignature(snap(3, 15, "';' expected")));
    expect(failureSignature({ testResult: null } as unknown as DojoSnapshot)).toBe('');
  });

  it('flags a result as stale only after a real edit', () => {
    expect(isStale('String s = sc.nextLine()', 'String s = sc.nextLine();')).toBe(true);
    expect(isStale('a  =  1', 'a = 1')).toBe(false); // whitespace only
    expect(isStale(null, 'x')).toBe(false); // code at run unknown: don't block
  });

  it('asking again about the same failure goes deeper instead of repeating level 1', () => {
    const first = nextFor(null, 'debug', 'f1')!;
    expect(first).toEqual({ endpoint: '/diagnose', mode: 'debug', level: 1, failure: 'f1' });
    const second = nextFor(first, 'debug', 'f1')!;
    expect(second.level).toBe(2);
    expect(nextFor({ ...second, level: 3 }, 'debug', 'f1')).toBeNull();
    expect(nextFor(second, 'debug', 'f2')!.level).toBe(1); // new failure starts over
    expect(nextFor(second, 'start')!).toEqual({ endpoint: '/coach', mode: 'start', level: 1 });
  });
});
