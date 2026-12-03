import { describe, expect, it } from 'vitest';
import {
  extractStatement,
  firstSentence,
  hashText,
  looksLikeHintsView,
  parseOpenedHints,
  parseTestCase,
  splitSections,
} from '../content/parse';

const PANE = `Challenge #4
Skip in 4m 24s
Find the integer square root of x.
Input Format
One integer x
Output Format
One integer
Constraints
0 <= x <= 1000
Note: Do not use sqrt or **
Example 1
Input: 8
Output: 2`;

describe('extractStatement', () => {
  it('drops the label and the Skip countdown', () => {
    const text = extractStatement(PANE, 'Challenge #4');
    expect(text.startsWith('Find the integer square root')).toBe(true);
    expect(text).not.toMatch(/Skip/);
  });
});

describe('hashText', () => {
  it('does not change when only the countdown ticks', () => {
    const a = extractStatement(PANE, 'Challenge #4');
    const b = extractStatement(PANE.replace('4m 24s', '4m 23s'), 'Challenge #4');
    expect(hashText(a)).toBe(hashText(b));
  });
  it('changes for a different statement and ignores whitespace', () => {
    expect(hashText('a  b')).toBe(hashText('a b'));
    expect(hashText('a b')).not.toBe(hashText('a c'));
    expect(hashText('x')).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('splitSections', () => {
  const s = splitSections(extractStatement(PANE, 'Challenge #4'));
  it('splits the headings', () => {
    expect(s.description).toBe('Find the integer square root of x.');
    expect(s.inputFormat).toBe('One integer x');
    expect(s.outputFormat).toBe('One integer');
    expect(s.examples).toContain('Input: 8');
  });
  it('keeps Constraints and Note together, including a one-line note', () => {
    expect(s.constraints).toContain('0 <= x <= 1000');
    expect(s.constraints).toContain('Do not use sqrt or **');
  });
});

describe('firstSentence', () => {
  it('takes the first sentence and truncates long ones', () => {
    expect(firstSentence('Add two numbers. Then print.')).toBe('Add two numbers.');
    expect(firstSentence('x'.repeat(300)).length).toBeLessThanOrEqual(120);
  });
});

describe('parseTestCase', () => {
  it('splits Input, Expected Output and Output', () => {
    const t = parseTestCase('Input\n8\nExpected Output\n2\nOutput\n4');
    expect(t).toEqual({ input: '8', expectedOutput: '2', output: '4', compilerMessage: '' });
  });
  it('handles colons and multi-line values', () => {
    const t = parseTestCase('Input:\n1\n2\nExpected Output:\n3\nOutput:\n5');
    expect(t.input).toBe('1\n2');
    expect(t.output).toBe('5');
  });
  it('keeps a Java compile error out of Expected Output', () => {
    // Text as Dojo shows it (verified 3 Dec 2026): "Compiler Message" sits between Expected Output and Output.
    const t = parseTestCase(
      "Input\nProgramming is fun!\nExpected Output\nYou entered: Programming is fun!\nCompiler Message\nSolution.java:8: error: ';' expected\n        String s = sc.nextLine()\n1 error\nOutput\n",
    );
    expect(t.expectedOutput).toBe('You entered: Programming is fun!');
    expect(t.compilerMessage).toContain("Solution.java:8: error: ';' expected");
    expect(t.output).toBe('');
  });
});

describe('parseOpenedHints', () => {
  it('keeps opened hints and skips hidden ones', () => {
    const hints = parseOpenedHints(
      'Hint 1\nThink about what sqrt means.\nHint 2\nThis hint is hidden. Would you like to view it?\nView Hint\nHint 3\nView Hint',
    );
    expect(hints).toEqual([{ n: 1, text: 'Think about what sqrt means.' }]);
  });
  it('reads a hint on the heading line', () => {
    expect(parseOpenedHints('Hint 1: Try binary search\nHint 2\nView Hint')).toEqual([
      { n: 1, text: 'Try binary search' },
    ]);
  });
  it('returns nothing when every hint is hidden', () => {
    expect(parseOpenedHints('Hint 1\nThis hint is hidden. Would you like to view it?')).toEqual([]);
  });
});

describe('looksLikeHintsView', () => {
  it('tells the Hints tab from the description', () => {
    expect(looksLikeHintsView('Hint 1\nsomething')).toBe(true);
    expect(looksLikeHintsView(PANE)).toBe(false);
  });
});
