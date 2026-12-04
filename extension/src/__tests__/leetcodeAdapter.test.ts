// @vitest-environment jsdom
// The LeetCode adapter against hand-made pages shaped like the candidate selectors in docs/PLAN-v3.md.
// This proves the wiring and the text parsing; it does NOT prove the real site's selectors (unverified).
import { beforeEach, describe, expect, it } from 'vitest';
import { leetcodeAdapter, parseLeetCodeResult, parseLeetCodeStatement } from '../content/sites/leetcode';

const BLOCKS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'PRE', 'LI', 'UL', 'SUMMARY']);
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  const inner = [...node.childNodes].map(textOf).join('');
  return BLOCKS.has((node as Element).tagName) ? `${inner}\n` : inner;
}
Object.defineProperty(HTMLElement.prototype, 'innerText', {
  get() {
    return textOf(this);
  },
});
Element.prototype.getClientRects = function () {
  return [{}] as unknown as DOMRectList;
};

const DESCRIPTION = `
<div class="text-title-large"><a href="/problems/two-sum/">1. Two Sum</a></div>
<div data-track-load="description_content">
 <p>Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.</p>
 <p>You may assume that each input has exactly one solution.</p>
 <p><strong>Example 1:</strong></p>
 <pre>Input: nums = [2,7,11,15], target = 9
Output: [0,1]</pre>
 <p><strong>Constraints:</strong></p>
 <ul><li>2 &lt;= nums.length &lt;= 10^4</li><li>Only one valid answer exists.</li></ul>
 <p><strong>Follow-up:</strong> Can you come up with an algorithm that is less than O(n^2) time complexity?</p>
</div>`;
const EDITOR = `<button>Python3</button><div class="monaco-editor"><div>editor text</div></div>`;
const result = (inner: string) => `<div data-e2e-locator="console-result">${inner}</div>`;

const WRONG = result(`<div>Wrong Answer</div><div>Runtime: 0 ms</div><div>Case 1</div><div>Case 2</div>
 <div>Input</div><div>nums =</div><div>[2,7,11,15]</div><div>target =</div><div>9</div>
 <div>Output</div><div>[1,2]</div><div>Expected</div><div>[0,1]</div>`);

function setPage(html: string, path = '/problems/two-sum/') {
  history.pushState({}, '', path);
  document.body.innerHTML = html;
}

beforeEach(() => setPage(DESCRIPTION + EDITOR));

describe('LeetCode adapter: practice pages (hard rule 7)', () => {
  const ok = (path: string) => leetcodeAdapter.isPracticePage(new URL(`https://leetcode.com${path}`));
  it('accepts problems and their tabs only', () => {
    expect(ok('/problems/two-sum/')).toBe(true);
    expect(ok('/problems/two-sum/description/')).toBe(true);
    expect(ok('/problems/two-sum/submissions/')).toBe(true);
    expect(ok('/contest/weekly-contest-300/problems/two-sum/')).toBe(false);
    expect(ok('/contest/weekly-contest-300/')).toBe(false);
    expect(ok('/problemset/')).toBe(false);
  });
});

describe('LeetCode adapter: challenge', () => {
  it('reads id (the slug), title, statement, constraints and examples', () => {
    const c = leetcodeAdapter.readChallenge()!;
    expect(c.id).toBe('two-sum');
    expect(c.title).toBe('1. Two Sum');
    expect(c.statement).toContain('return indices of the two numbers');
    expect(c.statement).not.toContain('Example 1');
    expect(c.examples).toContain('Input: nums = [2,7,11,15], target = 9');
    expect(c.constraints).toContain('2 <= nums.length <= 10^4');
    expect(c.constraints).toContain('Follow-up');
  });

  it('falls back to the page title and finds the statement without the data attribute', () => {
    document.title = 'Two Sum - LeetCode';
    setPage(DESCRIPTION.replace('div class="text-title-large"', 'div').replace(' data-track-load="description_content"', '') + EDITOR);
    const c = leetcodeAdapter.readChallenge()!;
    expect(c.title).toBe('Two Sum');
    expect(c.statement).toContain('return indices');
  });

  it('keeps the challenge when the statement is not on the page (another tab)', () => {
    leetcodeAdapter.readChallenge();
    setPage(EDITOR, '/problems/two-sum/submissions/');
    expect(leetcodeAdapter.readChallenge()!.statement).toContain('return indices');
  });

  it('returns empty, not an error, when nothing matches', () => {
    setPage('<div>nothing here</div>', '/problems/unknown-one/');
    const c = leetcodeAdapter.readChallenge()!;
    expect(c.id).toBe('unknown-one');
    expect(c.statement).toBe('');
    expect(leetcodeAdapter.readTestResult()).toBeNull();
    expect(leetcodeAdapter.languageFromPage()).toBeNull();
    expect(leetcodeAdapter.regions()).toEqual({ problem: null, code: null, tests: null });
    expect(leetcodeAdapter.runState()).toEqual({ running: false, score: '' });
  });

  it('returns null off a problem URL', () => {
    setPage(DESCRIPTION, '/problemset/');
    expect(leetcodeAdapter.readChallenge()).toBeNull();
  });
});

describe('LeetCode adapter: results', () => {
  it('Wrong Answer: visible case, 0/1', () => {
    document.body.insertAdjacentHTML('beforeend', WRONG);
    const r = leetcodeAdapter.readTestResult()!;
    expect(r).toMatchObject({ passed: 0, total: 1, text: 'Wrong Answer' });
    expect(r.selectedCase).toMatchObject({ hidden: false, input: 'nums = [2,7,11,15]\ntarget = 9', output: '[1,2]', expectedOutput: '[0,1]' });
    expect(leetcodeAdapter.runState()).toEqual({ running: false, score: '0/1' });
  });

  it('Compile Error: the message goes in compilerMessage', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Compile Error</div><div>Line 5: Char 9: error: use of undeclared identifier foo</div>'));
    const r = leetcodeAdapter.readTestResult()!;
    expect(r.passed).toBe(0);
    expect(r.selectedCase?.compilerMessage).toBe('Line 5: Char 9: error: use of undeclared identifier foo');
  });

  it('Submit: counts come from "N / M testcases passed"', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Wrong Answer</div><div>12 / 57 testcases passed</div><div>Input</div><div>x =</div><div>3</div><div>Output</div><div>1</div><div>Expected</div><div>2</div>'));
    expect(leetcodeAdapter.readTestResult()).toMatchObject({ passed: 12, total: 57, text: 'Wrong Answer · 12 / 57 testcases passed' });
  });

  it('Accepted without counts is 1/1; with counts it is all of them', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Accepted</div><div>Runtime: 0 ms</div>'));
    expect(leetcodeAdapter.readTestResult()).toMatchObject({ passed: 1, total: 1, selectedCase: null });
    document.querySelector('[data-e2e-locator]')!.remove();
    document.body.insertAdjacentHTML('beforeend', result('<div>Accepted</div><div>57 / 57 testcases passed</div>'));
    expect(leetcodeAdapter.readTestResult()).toMatchObject({ passed: 57, total: 57 });
  });

  it('finds a lone verdict even without the result locator', () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="x"><div>Runtime Error</div><div>IndexError: list index out of range</div><div>Last Executed Input</div><div>nums =</div><div>[]</div></div>');
    const r = leetcodeAdapter.readTestResult()!;
    expect(r.selectedCase?.compilerMessage).toBe('IndexError: list index out of range');
    expect(r.selectedCase?.input).toBe('nums = []');
  });

  it('reports a run in progress', () => {
    document.body.insertAdjacentHTML('beforeend', '<div>Judging...</div>');
    expect(leetcodeAdapter.runState()).toEqual({ running: true, score: '' });
  });

  it('does not take the word Accepted in the statement for a result', () => {
    setPage(DESCRIPTION.replace('You may assume', 'Accepted answers are fine. You may assume') + EDITOR);
    expect(leetcodeAdapter.readTestResult()).toBeNull();
  });
});

describe('LeetCode adapter: language, hints, regions', () => {
  it('reads the language picker text, but not other buttons', () => {
    expect(leetcodeAdapter.languageFromPage()).toBe('Python3');
    setPage(DESCRIPTION + '<button>Submit</button><button>C++</button>' + '<div class="monaco-editor"></div>');
    expect(leetcodeAdapter.languageFromPage()).toBe('C++');
    setPage('<button>Run</button><button>TypeScript</button>');
    expect(leetcodeAdapter.languageFromPage()).toBe('TypeScript'); // read as-is; language.ts decides it's unsupported
  });

  it('reads only hints whose toggle is already open', () => {
    setPage(
      DESCRIPTION +
        '<details open><summary>Hint 1</summary><div>A really brute force way would be to search for all possible pairs.</div></details>' +
        '<details><summary>Hint 2</summary><div>Secret hint two.</div></details>' +
        EDITOR,
    );
    const hints = leetcodeAdapter.readOpenedHints('two-sum');
    expect(hints).toHaveLength(1);
    expect(hints[0]).toContain('brute force');
    expect(hints.join(' ')).not.toContain('Secret');
  });

  it('finds the three scan regions', () => {
    document.body.insertAdjacentHTML('beforeend', WRONG);
    const r = leetcodeAdapter.regions();
    expect(r.problem?.getAttribute('data-track-load')).toBe('description_content');
    expect(r.code?.classList.contains('monaco-editor')).toBe(true);
    expect(r.tests?.getAttribute('data-e2e-locator')).toBe('console-result');
  });
});

describe('LeetCode parsing helpers', () => {
  it('splits a statement into description, examples and constraints', () => {
    const s = parseLeetCodeStatement('Find it.\n\nExample 1:\nInput: a\nOutput: b\n\nConstraints:\n1 <= n\nFollow up: faster?');
    expect(s).toEqual({ description: 'Find it.', examples: 'Example 1:\nInput: a\nOutput: b', constraints: '1 <= n\nFollow up: faster?' });
  });

  it('returns null for text with no verdict', () => {
    expect(parseLeetCodeResult('Console\nTestcase')).toBeNull();
  });

  it('Time Limit Exceeded keeps its last input and has no error text', () => {
    const r = parseLeetCodeResult('Time Limit Exceeded\n20 / 60 testcases passed\nLast Executed Input\nnums =\n[1,2,3]')!;
    expect(r).toMatchObject({ verdict: 'Time Limit Exceeded', passed: 20, total: 60, error: '', input: 'nums = [1,2,3]' });
  });
});
