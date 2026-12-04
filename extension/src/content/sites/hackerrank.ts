// The HackerRank adapter (www.hackerrank.com/challenges/<slug>/problem). /contests/*, /test/*, /x/* and
// anything with "assessment" in the path are never practice pages.
//
// NOT VERIFIED on the live site: every selector below is a candidate (docs/PLAN-v3.md or a guess from the
// visible wording). They are all in this one table so the morning check (probe, then fix what comes back
// empty) only touches here. Every read is wrapped in `soft`: a missing element returns empty, never
// throws. It reads only what is visible and never clicks anything (hard rule 5). HackerRank has no hints
// panel this adapter reads, so `readOpenedHints` is always empty.

import type { Challenge, TestCase, TestResult } from '../../shared/messages';
import { isHackerRankPracticePath } from '../../shared/paths';
import { firstSentence } from '../parse';
import { EDITOR_SELECTOR, findText, innerText, insideEditor, isVisible, soft } from './dom';
import type { Regions, RunState, SiteAdapter } from './types';

export const HACKERRANK_SELECTORS = {
  statement: '.challenge-body-html, .problem-statement', // the problem text
  title: '.hr_tour-challenge-name, h1.ui-icon-label, h1', // else document.title minus " | HackerRank"
  result: '.challenge-response, .run-code-result, [class*="compile-output"]', // verdict + blocks after Run / Submit
  languageControl: '.select-language, button, [role="combobox"], [role="button"], .select2-chosen', // found by its text (LANGUAGE_RE)
} as const;

const SEL = HACKERRANK_SELECTORS;
const MAX_STATEMENT_CHARS = 8000;

// First line of a result. "Congratulations..." (sample cases or whole submission passed) counts as passed.
const VERDICT_RE =
  /^(Compilation error|Compile error|Wrong Answer|Runtime Error|Terminated due to timeout|Time ?limit exceeded|Congratulations\b.*|Accepted)(?:\s*[:;][()DPp]?)?$/i;
const COUNT_RE = /(\d+)\s*(?:\/|out of)\s*(\d+)\s*(?:test ?cases?|tests)(?:\s+(passed|failed))?/i;
const RUNNING_RE = /^\s*(Processing|Running|Compiling|Submitting|Evaluating)(\.{1,3}|…)?\s*$/i;
const LANGUAGE_RE =
  /^(Python ?\d*(?:\.\d+)*|PyPy ?\d*|C\+\+ ?\d*|C ?\d*|C#|Java ?\d*|JavaScript(?: \(Node\.js\))?|TypeScript|Go|Rust|Kotlin|Swift|Ruby|PHP|Scala|Perl|Bash|R|Haskell|Dart)$/i;

// ---- Pure text parsing (tested on strings) -------------------------------------------------

export interface HackerRankStatement {
  description: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: string;
}

// "Input Format", "Output Format", "Constraints" and "Sample Input / Sample Output / Explanation" headings.
export function parseHackerRankStatement(text: string): HackerRankStatement {
  const buckets: Record<keyof HackerRankStatement, string[]> = {
    description: [],
    inputFormat: [],
    outputFormat: [],
    constraints: [],
    examples: [],
  };
  let current: keyof HackerRankStatement = 'description';
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    const heading = line.match(/^(Input Format|Output Format|Constraints|Note|Sample Input|Sample Output|Explanation)\s*\d*\s*:?$/i);
    if (heading) {
      const name = heading[1].toLowerCase();
      if (name === 'input format') current = 'inputFormat';
      else if (name === 'output format') current = 'outputFormat';
      else if (name === 'constraints' || name === 'note') current = 'constraints';
      else {
        current = 'examples';
        buckets.examples.push(line);
      }
      continue;
    }
    buckets[current].push(line);
  }
  const join = (lines: string[]) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    description: join(buckets.description),
    inputFormat: join(buckets.inputFormat),
    outputFormat: join(buckets.outputFormat),
    constraints: join(buckets.constraints),
    examples: join(buckets.examples),
  };
}

export interface HackerRankResult {
  verdict: string; // the first result line, e.g. "Wrong Answer"
  passed: number;
  total: number;
  input: string;
  output: string;
  expected: string;
  message: string; // "Compiler Message" or the stderr block
}

// Reads the result area's text: a verdict line, then blocks labelled "Input (stdin)", "Your Output (stdout)",
// "Expected Output", "Compiler Message" / "Error (stderr)". Counts that aren't shown become 0/1 (failing) or
// 1/1 (Congratulations).
export function parseHackerRankResult(text: string): HackerRankResult | null {
  const lines = text.split('\n').map((l) => l.replace(/\s+$/, ''));
  const at = lines.findIndex((l) => VERDICT_RE.test(l.trim()));
  if (at < 0) return null;
  const verdict = lines[at].trim().replace(/\s*[:;][()DPp]?$/, ''); // "Wrong Answer :(" -> "Wrong Answer"
  const passedAll = /^(congratulations|accepted)/i.test(verdict);
  const count = text.match(COUNT_RE);
  const total = count ? Math.max(1, Number(count[2])) : 1;
  // "2/2 test cases failed" counts failures, not passes.
  let passed = count ? (count[3]?.toLowerCase() === 'failed' ? total - Number(count[1]) : Number(count[1])) : passedAll ? total : 0;
  // A failing verdict is never a full pass, whatever the counts say (no false win screens).
  if (!passedAll) passed = Math.min(passed, total - 1);
  passed = Math.max(0, passed);

  const blocks: Record<'input' | 'output' | 'expected' | 'message', string[]> = { input: [], output: [], expected: [], message: [] };
  let current: keyof typeof blocks | null = null;
  for (const raw of lines.slice(at + 1)) {
    const label = raw.trim().toLowerCase();
    if (label.startsWith('input (stdin)') || label === 'input') current = 'input';
    else if (label.startsWith('your output') || label === 'output') current = 'output';
    else if (label.startsWith('expected output')) current = 'expected';
    else if (label === 'compiler message' || label.startsWith('error (stderr)')) current = 'message';
    else if (/^(sample )?test ?case\s*\d+$/.test(label) || COUNT_RE.test(label) || label === 'download') continue; // tabs, counts, links
    else if (current) blocks[current].push(raw);
  }
  const join = (ls: string[]) => ls.join('\n').trim();
  return {
    verdict,
    passed,
    total,
    input: join(blocks.input),
    output: join(blocks.output),
    expected: join(blocks.expected),
    message: join(blocks.message),
  };
}

function toTestResult(r: HackerRankResult): TestResult {
  const hasCase = !!(r.input || r.output || r.expected || r.message);
  const selectedCase: TestCase | null = hasCase
    ? { hidden: false, input: r.input, expectedOutput: r.expected, output: r.output, compilerMessage: r.message }
    : null;
  const counted = r.total > 1 ? ` · ${r.passed}/${r.total} test cases` : '';
  return { passed: r.passed, total: r.total, text: `${r.verdict}${counted}`, selectedCase };
}

// ---- Page reads -----------------------------------------------------------------------------

function slug(): string {
  return location.pathname.match(/^\/challenges\/([^/]+)\/problem/)?.[1] ?? '';
}

function visible(selector: string): Element | null {
  return [...document.querySelectorAll(selector)].find((el) => isVisible(el) && !insideEditor(el)) ?? null;
}

// The statement container: the candidate selectors, else the block around the "Input Format" heading.
function findStatement(): Element | null {
  const byClass = visible(SEL.statement);
  if (byClass) return byClass;
  const node = findText((t) => /^\s*Input Format\s*$/i.test(t));
  let el = node?.parentElement ?? null;
  while (el && el !== document.body && innerText(el).length <= 150 && !el.querySelector(EDITOR_SELECTOR)) el = el.parentElement;
  return el && el !== document.body && !el.querySelector(EDITOR_SELECTOR) ? el : null;
}

function readTitle(): string {
  const heading = [...document.querySelectorAll(SEL.title)].find((el) => isVisible(el) && !insideEditor(el) && innerText(el).trim());
  const text = heading ? innerText(heading).replace(/\s+/g, ' ').trim() : '';
  return text || document.title.replace(/\s*[|\-–]\s*HackerRank.*$/i, '').trim();
}

let lastChallenge: Challenge | null = null;

function readChallenge(): Challenge | null {
  const id = slug();
  if (!id) return null;
  const statement = findStatement();
  const text = statement ? innerText(statement).slice(0, MAX_STATEMENT_CHARS) : '';
  // Another tab (submissions, leaderboard, editorial) may replace the statement: keep what we have.
  if (!text.trim() && lastChallenge?.id === id) return lastChallenge;
  const sections = parseHackerRankStatement(text);
  const title = readTitle() || id;
  lastChallenge = {
    id,
    label: title,
    title: title || firstSentence(sections.description),
    statement: sections.description,
    inputFormat: sections.inputFormat,
    outputFormat: sections.outputFormat,
    constraints: sections.constraints,
    examples: sections.examples,
  };
  return lastChallenge;
}

// The result area: the candidate selectors, else the block around a lone verdict line.
function resultText(): string {
  for (const el of document.querySelectorAll(SEL.result)) {
    if (!isVisible(el) || insideEditor(el)) continue;
    const text = innerText(el);
    if (parseHackerRankResult(text)) return text;
  }
  const node = findText((t) => VERDICT_RE.test(t.trim()));
  let el = node?.parentElement ?? null;
  // Climb to the first block that holds more than the verdict line itself (the message, the cases).
  for (let up = 0; el && up < 4 && el !== document.body && !el.querySelector(EDITOR_SELECTOR); up++) {
    const text = innerText(el);
    if (text.split('\n').filter((l) => l.trim()).length > 1) return text;
    el = el.parentElement;
  }
  return node?.nodeValue ?? '';
}

function readTestResult(): TestResult | null {
  return soft(() => {
    const parsed = parseHackerRankResult(resultText());
    return parsed ? toTestResult(parsed) : null;
  }, null);
}

function runState(): RunState {
  return soft(
    () => {
      const running = !!findText((t) => RUNNING_RE.test(t));
      const result = running ? null : readTestResult();
      return { running, score: result ? `${result.passed}/${result.total}` : '' };
    },
    { running: false, score: '' },
  );
}

function languageFromPage(): string | null {
  return soft(() => {
    for (const control of document.querySelectorAll(SEL.languageControl)) {
      const text = innerText(control).replace(/\s+/g, ' ').trim();
      if (LANGUAGE_RE.test(text) && isVisible(control) && !insideEditor(control)) return text;
    }
    return null;
  }, null);
}

function regions(): Regions {
  return soft(
    () => ({
      problem: findStatement(),
      code: [...document.querySelectorAll(EDITOR_SELECTOR)].find(isVisible) ?? null,
      tests: visible(SEL.result),
    }),
    { problem: null, code: null, tests: null },
  );
}

export const hackerrankAdapter: SiteAdapter = {
  site: 'hackerrank',
  isPracticePage: (url) => isHackerRankPracticePath(url.pathname),
  editorSelector: EDITOR_SELECTOR,
  readChallenge: () => soft(readChallenge, null),
  readTestResult,
  readOpenedHints: () => [], // HackerRank: nothing read (hard rule 5: only hints the student opened, none supported)
  languageFromPage,
  runState,
  readsCode: false,
  regions,
};
