// @vitest-environment jsdom
// The Dojo adapter against a hand-made workout page. This proves the moved Dojo code still reads a page
// shaped like Dojo's; it is not a check against the live site.
import { beforeEach, describe, expect, it } from 'vitest';
import { dojoAdapter } from '../content/sites/dojo';

// jsdom has no layout: give every element a size, and make innerText read the text with a line
// break after each block element, as a browser does.
const BLOCKS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'PRE', 'LI']);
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

const PAGE = (banner: string, extra = '') => `
<div id="left"><h2>Challenge #4</h2>
 <p>Given a non-negative integer x, return the square root of x rounded down.</p>
 <h3>Input Format</h3><p>One integer</p><h3>Output Format</h3><p>One integer</p>
 <h3>Constraints</h3><p>No sqrt allowed</p></div>
<div id="right"><div class="monaco-editor"><div>editor text</div></div>
 <div id="banner">${banner}</div>
 <div><div>Input:</div><pre>8</pre><div>Expected Output:</div><pre>2</pre><div>Output:</div><pre>4</pre></div>${extra}</div>`;

beforeEach(() => {
  document.body.innerHTML = PAGE('You have passed 3/15 tests');
});

describe('Dojo adapter', () => {
  it('reads the challenge, test result, run state and regions', () => {
    const c = dojoAdapter.readChallenge()!;
    expect(c.label).toBe('Challenge #4');
    expect(c.statement).toContain('square root of x');
    expect(c.inputFormat).toBe('One integer');
    expect(c.constraints).toBe('No sqrt allowed');
    expect(c.id).toMatch(/^[0-9a-f]+$/); // the adapter's id is the hash; the content script adds "dojo:"
    const r = dojoAdapter.readTestResult()!;
    expect(r).toMatchObject({ passed: 3, total: 15, checksFailed: '' });
    expect(r.selectedCase).toMatchObject({ hidden: false, input: '8', expectedOutput: '2', output: '4' });
    expect(dojoAdapter.runState()).toEqual({ running: false, score: '3/15' });
    const regions = dojoAdapter.regions();
    expect(regions.code?.className).toBe('monaco-editor');
    expect(regions.problem?.id).toBe('left');
    expect(regions.tests?.id).toBe('banner');
  });

  it('"0/0" is a run in progress; a failed required check marks the score with "!"', () => {
    document.body.innerHTML = PAGE('You have passed 0/0 tests');
    expect(dojoAdapter.runState()).toEqual({ running: true, score: '' });
    expect(dojoAdapter.readTestResult()).toBeNull();
    document.body.innerHTML = PAGE('You have passed 15/15 tests', "<p>Your code didn't pass all the required checks. Do not use sqrt.</p>");
    expect(dojoAdapter.runState()).toEqual({ running: false, score: '15/15!' });
    expect(dojoAdapter.readTestResult()!.checksFailed).toContain('required checks');
  });

  it('language comes from the workout URL, and an empty page reads as nothing', () => {
    expect(dojoAdapter.languageFromPage()).toBeNull(); // jsdom's URL is not a workout
    document.body.innerHTML = '';
    expect(dojoAdapter.readTestResult()).toBeNull();
    expect(dojoAdapter.runState()).toEqual({ running: false, score: '' });
  });

  it('has no hints before any are opened', () => {
    expect(dojoAdapter.readOpenedHints('abc')).toEqual([]);
    expect(dojoAdapter.readOpenedHints('')).toEqual([]);
  });
});
