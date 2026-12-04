// @vitest-environment jsdom
// The HackerRank adapter against hand-made pages shaped like the candidate selectors and the wording seen in
// docs/PLAN-v3.md. This proves the wiring and the text parsing; it does NOT prove the real site's selectors.
import { beforeEach, describe, expect, it } from 'vitest';
import { hackerrankAdapter, parseHackerRankResult, parseHackerRankStatement } from '../content/sites/hackerrank';
import { fromSaved, isEdited, isUnlocked, observe, STARTER_DELAY_MS } from '../shared/attempt';

const BLOCKS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'PRE', 'LI', 'UL']);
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

const STATEMENT = `
<h1 class="ui-icon-label">Simple Array Sum</h1>
<div class="challenge-body-html">
 <p>Given an array of integers, find the sum of its elements.</p>
 <h3>Input Format</h3><p>The first line contains an integer n. The next line contains n space-separated integers.</p>
 <h3>Constraints</h3><p>0 &lt; n, ar[i] &lt;= 1000</p>
 <h3>Output Format</h3><p>Print the sum of the array's elements as a single integer.</p>
 <h3>Sample Input 0</h3><pre>6
1 2 3 4 10 11</pre>
 <h3>Sample Output 0</h3><pre>31</pre>
 <h3>Explanation 0</h3><p>1+2+3+4+10+11 = 31.</p>
</div>`;
const EDITOR = `<div class="select2-chosen">Python 3</div><div class="monaco-editor"><div>editor text</div></div>`;
const result = (inner: string) => `<div class="challenge-response">${inner}</div>`;

const WRONG = result(`<div>Wrong Answer</div><div>Test case 0</div>
 <div>Input (stdin)</div><div>6</div><div>1 2 3 4 10 11</div>
 <div>Your Output (stdout)</div><div>30</div><div>Expected Output</div><div>31</div>`);

function setPage(html: string, path = '/challenges/simple-array-sum/problem') {
  history.pushState({}, '', path);
  document.body.innerHTML = html;
}

beforeEach(() => setPage(STATEMENT + EDITOR));

describe('HackerRank adapter: practice pages (hard rule 7)', () => {
  const ok = (path: string) => hackerrankAdapter.isPracticePage(new URL(`https://www.hackerrank.com${path}`));
  it('accepts /challenges/<slug>/problem only', () => {
    expect(ok('/challenges/simple-array-sum/problem')).toBe(true);
    expect(ok('/contests/week-1/challenges/simple-array-sum/problem')).toBe(false);
    expect(ok('/test/abc123/questions/xyz')).toBe(false);
    expect(ok('/x/assessment/challenges/a/problem')).toBe(false);
    expect(ok('/challenges/simple-array-sum/leaderboard')).toBe(false);
    expect(ok('/domains/algorithms')).toBe(false);
  });
});

describe('HackerRank adapter: challenge', () => {
  it('reads id (the slug), title and the five sections', () => {
    const c = hackerrankAdapter.readChallenge()!;
    expect(c.id).toBe('simple-array-sum');
    expect(c.title).toBe('Simple Array Sum');
    expect(c.statement).toBe('Given an array of integers, find the sum of its elements.');
    expect(c.inputFormat).toContain('n space-separated integers');
    expect(c.constraints).toContain('0 < n, ar[i] <= 1000');
    expect(c.outputFormat).toContain('single integer');
    expect(c.examples).toContain('Sample Input 0');
    expect(c.examples).toContain('1 2 3 4 10 11');
    expect(c.examples).toContain('Explanation 0');
  });

  it('falls back to the page title and finds the statement by its Input Format heading', () => {
    document.title = 'Simple Array Sum | HackerRank';
    setPage(STATEMENT.replace('<h1 class="ui-icon-label">Simple Array Sum</h1>', '').replace(' class="challenge-body-html"', '') + EDITOR);
    const c = hackerrankAdapter.readChallenge()!;
    expect(c.title).toBe('Simple Array Sum');
    expect(c.inputFormat).toContain('space-separated');
  });

  it('keeps the challenge when the statement leaves the page (another tab)', () => {
    hackerrankAdapter.readChallenge();
    setPage(EDITOR);
    expect(hackerrankAdapter.readChallenge()!.statement).toContain('find the sum');
  });

  it('returns empty, not an error, when nothing matches', () => {
    setPage('<div>nothing here</div>', '/challenges/another-one/problem');
    const c = hackerrankAdapter.readChallenge()!;
    expect(c.id).toBe('another-one');
    expect(c.statement).toBe('');
    expect(hackerrankAdapter.readTestResult()).toBeNull();
    expect(hackerrankAdapter.languageFromPage()).toBeNull();
    expect(hackerrankAdapter.regions()).toEqual({ problem: null, code: null, tests: null });
    expect(hackerrankAdapter.runState()).toEqual({ running: false, score: '' });
    expect(hackerrankAdapter.readOpenedHints('another-one')).toEqual([]);
  });

  it('returns null off a challenge URL', () => {
    setPage(STATEMENT, '/domains/algorithms');
    expect(hackerrankAdapter.readChallenge()).toBeNull();
  });
});

describe('HackerRank adapter: results', () => {
  it('Wrong Answer: the visible case, 0/1', () => {
    document.body.insertAdjacentHTML('beforeend', WRONG);
    const r = hackerrankAdapter.readTestResult()!;
    expect(r).toMatchObject({ passed: 0, total: 1, text: 'Wrong Answer' });
    expect(r.selectedCase).toMatchObject({ hidden: false, input: '6\n1 2 3 4 10 11', output: '30', expectedOutput: '31' });
    expect(hackerrankAdapter.runState()).toEqual({ running: false, score: '0/1' });
  });

  it('Compilation error: the compiler message is kept', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Compilation error</div><div>Compiler Message</div><div>solution.py:3: SyntaxError: invalid syntax</div>'));
    const r = hackerrankAdapter.readTestResult()!;
    expect(r.passed).toBe(0);
    expect(r.selectedCase?.compilerMessage).toBe('solution.py:3: SyntaxError: invalid syntax');
  });

  it('Runtime Error: the stderr block goes in the same field', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Runtime Error</div><div>Error (stderr)</div><div>IndexError: list index out of range</div>'));
    expect(hackerrankAdapter.readTestResult()?.selectedCase?.compilerMessage).toBe('IndexError: list index out of range');
  });

  it('Congratulations is 1/1', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Congratulations! You passed the sample test cases.</div>'));
    expect(hackerrankAdapter.readTestResult()).toMatchObject({ passed: 1, total: 1, selectedCase: null });
  });

  it('uses "N / M test cases" counts when shown', () => {
    document.body.insertAdjacentHTML('beforeend', result('<div>Wrong Answer</div><div>3 / 12 test cases passed</div>'));
    expect(hackerrankAdapter.readTestResult()).toMatchObject({ passed: 3, total: 12 });
  });

  it('finds a lone verdict without the result selectors', () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="x"><div>Wrong Answer</div><div>Expected Output</div><div>31</div></div>');
    expect(hackerrankAdapter.readTestResult()?.selectedCase?.expectedOutput).toBe('31');
  });

  it('reports a run in progress', () => {
    document.body.insertAdjacentHTML('beforeend', '<div>Processing...</div>');
    expect(hackerrankAdapter.runState()).toEqual({ running: true, score: '' });
  });

  it('does not take the statement for a result', () => {
    expect(hackerrankAdapter.readTestResult()).toBeNull();
  });

  it('finds a passing result even when an empty .challenge-response precedes it, and unlocks try-first', () => {
    const starter = 'def simpleArraySum(ar):\n    # Write your code here\n';
    const own = 'def simpleArraySum(ar):\n    return sum(ar)\n';
    document.body.insertAdjacentHTML('beforeend', result(''));
    let state = fromSaved(undefined);
    let now = 10_000;
    // Starter settles over STARTER_DELAY_MS with empty .challenge-response.
    let run = hackerrankAdapter.runState()!;
    state = observe(state, { code: starter, language: 'python', running: run.running, score: run.score, now });
    now += STARTER_DELAY_MS;
    run = hackerrankAdapter.runState()!;
    state = observe(state, { code: starter, language: 'python', running: run.running, score: run.score, now });
    expect(isEdited(state, starter, 'python')).toBe(false);

    // Student edits code.
    now += 500;
    state = observe(state, { code: own, language: 'python', running: false, score: '', now });
    expect(isEdited(state, own, 'python')).toBe(true);
    expect(isUnlocked(state, own, 'python')).toBe(false);

    // Student runs code -> "Congratulations, you passed the sample test case." appears in a second .challenge-response.
    document.body.insertAdjacentHTML(
      'beforeend',
      result('<p>Congratulations, you passed the sample test case.</p><div>Sample Test case 0</div>'),
    );
    now += 500;
    run = hackerrankAdapter.runState()!;
    expect(run).toEqual({ running: false, score: '1/1' });
    state = observe(state, { code: own, language: 'python', running: run.running, score: run.score, now });
    expect(isEdited(state, own, 'python')).toBe(true);
    expect(isUnlocked(state, own, 'python')).toBe(true);
  });
});

describe('HackerRank adapter: language, regions', () => {
  it('reads the language control text', () => {
    expect(hackerrankAdapter.languageFromPage()).toBe('Python 3');
    setPage(STATEMENT + '<button>Run Code</button><button>C++20</button><div class="monaco-editor"></div>');
    expect(hackerrankAdapter.languageFromPage()).toBe('C++20');
  });

  it('finds the three scan regions', () => {
    document.body.insertAdjacentHTML('beforeend', WRONG);
    const r = hackerrankAdapter.regions();
    expect(r.problem?.classList.contains('challenge-body-html')).toBe(true);
    expect(r.code?.classList.contains('monaco-editor')).toBe(true);
    expect(r.tests?.classList.contains('challenge-response')).toBe(true);
  });
});

describe('HackerRank parsing helpers', () => {
  it('splits sections', () => {
    const s = parseHackerRankStatement('Add them.\nInput Format\nTwo ints\nOutput Format\nTheir sum\nSample Input\n1 2\nSample Output\n3');
    expect(s).toMatchObject({ description: 'Add them.', inputFormat: 'Two ints', outputFormat: 'Their sum' });
    expect(s.examples).toBe('Sample Input\n1 2\nSample Output\n3');
  });

  it('returns null for text with no verdict', () => {
    expect(parseHackerRankResult('Run Code\nSubmit Code')).toBeNull();
  });
});

// Live HackerRank text, 4 Dec 2026 (Compare the Triplets, a wrong answer). It once showed a false win.
describe('HackerRank result text from the live site', () => {
  const wrong = [
    'Wrong Answer :(',
    '2/2 test cases failed',
    'Sample Test case 0',
    'Sample Test case 1',
    'Compiler Message',
    'Wrong Answer',
    'Input (stdin)',
    'Download',
    '5 6 7',
    '3 6 10',
    'Your Output (stdout)',
    'Download',
    '1 0',
    'Expected Output',
    'Download',
    '1 1',
  ].join('\n');

  it('reads "N/M test cases failed" as failures, never a win', () => {
    const r = parseHackerRankResult(wrong)!;
    expect(r.verdict).toBe('Wrong Answer');
    expect(r).toMatchObject({ passed: 0, total: 2 });
    expect(r.input).toBe('5 6 7\n3 6 10');
    expect(r.output).toBe('1 0');
    expect(r.expected).toBe('1 1');
    expect(r.message).toBe('Wrong Answer');
  });

  it('a failing verdict is never a full pass, whatever the count says', () => {
    expect(parseHackerRankResult('Wrong Answer\n3/3 test cases')!.passed).toBe(2);
  });

  it('a pass still counts as a pass', () => {
    const r = parseHackerRankResult('Congratulations!\nYou passed the sample test case.\n2/2 test cases passed')!;
    expect(r).toMatchObject({ passed: 2, total: 2 });
    expect(parseHackerRankResult('Congratulations :)')!).toMatchObject({ passed: 1, total: 1 });
  });
});
