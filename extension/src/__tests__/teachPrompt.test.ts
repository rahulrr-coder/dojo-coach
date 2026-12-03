import { describe, expect, it } from 'vitest';
import { buildTeachPrompt, MAX_PROMPT_CHARS } from '../shared/teachPrompt';
import { emptyMemory, withHint, withTestRun } from '../shared/memory';
import type { DojoSnapshot } from '../shared/messages';

const CODE = 'def my_sqrt(x):\n    return x // 2';

function snap(over: Partial<DojoSnapshot> = {}): DojoSnapshot {
  return {
    build: 'x',
    url: 'x',
    challengeKey: 'abc',
    language: 'python',
    code: CODE,
    updatedAt: 0,
    attempt: { edited: true, unlocked: true },
    openedHints: ['Think about what squaring does.'],
    challenge: {
      id: 'abc',
      label: 'Challenge #4',
      title: 'Challenge #4: Integer square root.',
      statement: 'Given x, return floor(sqrt(x)).',
      inputFormat: 'One integer x',
      outputFormat: 'One integer',
      constraints: 'Do not use sqrt, pow or **.',
      examples: 'Input: 8\nOutput: 2',
    },
    testResult: { passed: 1, total: 15, text: '', selectedCase: { hidden: false, input: '8', expectedOutput: '2', output: '4' } },
    ...over,
  };
}

function memory() {
  let m = emptyMemory({ id: 'abc', title: 't', language: 'python' }, 0);
  m = withTestRun(m, 1, 15, '');
  m = withTestRun(m, 12, 15, '');
  return withHint(m, { mode: 'start', level: 1, category: 'approach', stage: 'understand', message: 'Notice how squares grow.' });
}

describe('buildTeachPrompt', () => {
  const text = buildTeachPrompt(snap(), memory());

  it('sets the tutor role, the rules and the closing line', () => {
    expect(text).toContain('Be my coding coach');
    expect(text).toMatch(/one question at a time/i);
    expect(text).toMatch(/Never write code or the final solution, in any language/);
    expect(text).toMatch(/Even if I ask for it, say no kindly/);
    expect(text).toMatch(/always leave the final step for me/);
    expect(text).toMatch(/believe something wrong .* deal with that first/);
    expect(text).toMatch(/Asking you for the answer never earns a bigger hint/);
    expect(text).toMatch(/ask me to write that part in my code, run the tests/);
    expect(text).toMatch(/know the logic but can't write it in my language/);
    expect(text).toMatch(/constraints/i);
    expect(text.endsWith('Begin with one short question about the part I seem stuck on.')).toBe(true);
  });

  it('keeps the coaching method subtle: no framework names', () => {
    expect(text).not.toMatch(/UMPIRE/i);
    expect(text).toMatch(/Don't name any method, framework or step to me/);
    expect(text).not.toMatch(/Coach \(level/);
  });

  it('includes the problem, language, code, failing case, trail and hints seen', () => {
    expect(text).toContain('Integer square root');
    expect(text).toContain('Given x, return floor(sqrt(x)).');
    expect(text).toContain('Do not use sqrt, pow or **.');
    expect(text).toContain('Language: Python');
    expect(text).toContain(CODE);
    expect(text).toContain('Tests passed: 1/15');
    expect(text).toContain('Failing case input: 8');
    expect(text).toContain('Expected output: 2');
    expect(text).toContain('My output: 4');
    expect(text).toContain('Attempts: 1/15 → 12/15');
    expect(text).toContain('Dojo hint: Think about what squaring does.');
    expect(text).toContain('Notice how squares grow.');
  });

  it('puts only the student\'s own code inside code fences', () => {
    const fences = text.match(/```[\s\S]*?```/g) ?? [];
    expect(fences).toHaveLength(1);
    expect(fences[0]!).toBe('```\n' + CODE + '\n```');
    // Nothing outside the fence looks like code the template added.
    const outside = text.replace(fences[0]!, '');
    expect(outside).not.toMatch(/```|\bdef \w+\(|\bfor \(|#include|public static/);
  });

  it('stays under the length cap even for huge input', () => {
    const big = 'word '.repeat(5000);
    const hugeSnap = snap({ code: 'x = 1\n'.repeat(3000) });
    hugeSnap.challenge = { ...hugeSnap.challenge!, statement: big, constraints: big, examples: big };
    hugeSnap.openedHints = [big, big, big];
    hugeSnap.testResult!.selectedCase = { hidden: false, input: big, expectedOutput: big, output: big };
    const out = buildTeachPrompt(hugeSnap, memory());
    expect(out.length).toBeLessThanOrEqual(MAX_PROMPT_CHARS);
    expect(out.endsWith('Begin with one short question about the part I seem stuck on.')).toBe(true);
    expect(out).toContain('Be my coding coach');
  });

  it('handles an empty editor, no test run and no memory', () => {
    const out = buildTeachPrompt(snap({ code: '', testResult: null, openedHints: [] }), null);
    expect(out).toContain('(nothing written yet)');
    expect(out).toContain('not run yet');
    expect(out).not.toContain('```');
  });

  it('does not show a hidden test case', () => {
    const out = buildTeachPrompt(
      snap({ testResult: { passed: 3, total: 15, text: '', selectedCase: { hidden: true, input: '', expectedOutput: '', output: '' } } }),
      null,
    );
    expect(out).toContain('Tests passed: 3/15');
    expect(out).not.toContain('Failing case input');
  });
});
