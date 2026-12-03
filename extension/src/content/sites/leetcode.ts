// The LeetCode adapter (leetcode.com/problems/<slug>/ and its tabs). /contest/* is never a practice page.
//
// NOT VERIFIED on the live site: every selector below is a candidate taken from docs/PLAN-v3.md. They are
// all in this one table so the morning check (probe, then fix what comes back empty) only touches here.
// Every read is wrapped in `soft`: a missing element returns empty, never throws. It reads only what is
// visible and never clicks anything (hard rule 5): a hint counts only if its toggle is already open.

import type { Challenge, TestCase, TestResult } from '../../shared/messages';
import { isLeetCodePracticePath } from '../../shared/paths';
import { firstSentence } from '../parse';
import { EDITOR_SELECTOR, findText, innerText, insideEditor, isVisible, soft } from './dom';
import type { Regions, RunState, SiteAdapter } from './types';

export const LEETCODE_SELECTORS = {
  description: '[data-track-load="description_content"]', // the problem statement
  titleLink: 'div.text-title-large a[href^="/problems/"]', // "1. Two Sum"
  titleBlock: 'div.text-title-large',
  result: '[data-e2e-locator="console-result"]', // verdict + case blocks after Run / Submit
  languageButton: 'button', // the language picker is found by its text (LANGUAGE_BUTTON_RE)
  hintToggle: 'details, [aria-expanded]', // container of a "Hint N" toggle; read only when open
} as const;

const SEL = LEETCODE_SELECTORS;
const MAX_STATEMENT_CHARS = 8000;
const MAX_HINT_CHARS = 1000;

const VERDICTS = [
  'Accepted',
  'Wrong Answer',
  'Runtime Error',
  'Compile Error',
  'Time Limit Exceeded',
  'Memory Limit Exceeded',
  'Output Limit Exceeded',
];
const VERDICT_LINE_RE = new RegExp(`^(${VERDICTS.join('|')})$`, 'i');
const COUNT_RE = /(\d+)\s*\/\s*(\d+)\s*testcases?\s*passed/i;
const RUNNING_RE = /^\s*(Pending|Judging|Running)(\.{1,3}|…)?\s*$/i;
// Lines that end an error message: the case blocks, counts and stats LeetCode prints after it.
const BLOCK_LABEL_RE =
  /^(Case\s*\d+|Input|Last Executed Input|Stdout|Output|Expected|Runtime\b.*|Memory\b.*|\d+\s*\/\s*\d+\s*testcases?\s*passed.*|Submitted\b.*)$/i;
const LANGUAGE_BUTTON_RE =
  /^(C\+\+|Java|Python3?|JavaScript|TypeScript|C#|C|Go|Golang|Rust|Kotlin|Swift|Ruby|PHP|Scala|Dart|Racket|Erlang|Elixir|Bash|MySQL|MS SQL Server|Oracle|PostgreSQL|Pandas)$/i;

// ---- Pure text parsing (tested on strings) -------------------------------------------------

export interface LeetCodeStatement {
  description: string;
  examples: string;
  constraints: string;
}

// "Example N:" starts the examples, "Constraints:" (and "Follow up:") the constraints.
export function parseLeetCodeStatement(text: string): LeetCodeStatement {
  const buckets: Record<keyof LeetCodeStatement, string[]> = { description: [], examples: [], constraints: [] };
  let current: keyof LeetCodeStatement = 'description';
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (/^Examples?\s*\d*\s*:?$/i.test(line)) {
      current = 'examples';
      buckets.examples.push(line);
      continue;
    }
    if (/^Constraints\s*:?$/i.test(line)) {
      current = 'constraints';
      continue;
    }
    if (/^Follow[- ]?up\b/i.test(line)) {
      current = 'constraints';
      buckets.constraints.push(line);
      continue;
    }
    buckets[current].push(line);
  }
  const join = (lines: string[]) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { description: join(buckets.description), examples: join(buckets.examples), constraints: join(buckets.constraints) };
}

export interface LeetCodeResult {
  verdict: string; // canonical, e.g. "Wrong Answer"
  passed: number;
  total: number;
  error: string; // the message of a Runtime / Compile Error ('' otherwise)
  input: string;
  output: string;
  expected: string;
}

// Reads the result panel's text: verdict line, optional "N / M testcases passed", error message,
// then Input / Output / Expected blocks. Counts that aren't shown become 0/1 (failing) or 1/1 (Accepted).
export function parseLeetCodeResult(text: string): LeetCodeResult | null {
  const lines = text.split('\n').map((l) => l.replace(/\s+$/, ''));
  const at = lines.findIndex((l) => VERDICT_LINE_RE.test(l.trim()));
  if (at < 0) return null;
  const verdict = VERDICTS.find((v) => v.toLowerCase() === lines[at].trim().toLowerCase()) ?? lines[at].trim();
  const count = text.match(COUNT_RE);
  const accepted = verdict === 'Accepted';
  const total = count ? Number(count[2]) : 1;
  const passed = count ? Number(count[1]) : accepted ? 1 : 0;

  // Error message: the lines straight after the verdict, up to the first block label.
  const errorLines: string[] = [];
  let i = at + 1;
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (BLOCK_LABEL_RE.test(line)) break;
    if (line) errorLines.push(line);
  }
  const error = verdict === 'Runtime Error' || verdict === 'Compile Error' ? errorLines.join('\n') : '';

  const blocks: Record<'input' | 'output' | 'expected', string[]> = { input: [], output: [], expected: [] };
  let current: keyof typeof blocks | 'skip' | null = null;
  for (; i < lines.length; i++) {
    const label = lines[i].trim().toLowerCase();
    if (label === 'input' || label === 'last executed input') current = 'input';
    else if (label === 'output') current = 'output';
    else if (label === 'expected') current = 'expected';
    else if (label === 'stdout') current = 'skip';
    else if (/^case\s*\d+$/.test(label) || /^(runtime|memory)\b/.test(label) || COUNT_RE.test(label)) continue; // tabs and stats
    else if (current && current !== 'skip') blocks[current].push(lines[i]);
  }
  // "nums =" on one line and its value on the next read better as "nums = [2,7]".
  const join = (ls: string[]) => ls.join('\n').replace(/=\s*\n/g, '= ').trim();
  return { verdict, passed, total, error, input: join(blocks.input), output: join(blocks.output), expected: join(blocks.expected) };
}

function toTestResult(r: LeetCodeResult): TestResult {
  const hasCase = !!(r.input || r.output || r.expected || r.error);
  const selectedCase: TestCase | null = hasCase
    ? { hidden: false, input: r.input, expectedOutput: r.expected, output: r.output, compilerMessage: r.error }
    : null;
  const counted = r.total > 1 ? ` · ${r.passed} / ${r.total} testcases passed` : '';
  return { passed: r.passed, total: r.total, text: `${r.verdict}${counted}`, selectedCase };
}

// ---- Page reads -----------------------------------------------------------------------------

function slug(): string {
  return location.pathname.match(/^\/problems\/([^/]+)/)?.[1] ?? '';
}

function visible(selector: string): Element | null {
  return [...document.querySelectorAll(selector)].find((el) => isVisible(el) && !insideEditor(el)) ?? null;
}

// The statement container: the candidate selector, else the block around the "Example 1:" line.
function findDescription(): Element | null {
  const byAttr = visible(SEL.description);
  if (byAttr) return byAttr;
  const node = findText((t) => /^\s*Example\s*1\s*:?\s*$/.test(t));
  let el = node?.parentElement ?? null;
  while (el && el !== document.body && innerText(el).length <= 150 && !el.querySelector(EDITOR_SELECTOR)) el = el.parentElement;
  return el && el !== document.body && !el.querySelector(EDITOR_SELECTOR) ? el : null;
}

function readTitle(): string {
  const link = visible(SEL.titleLink) ?? visible(SEL.titleBlock);
  const text = link ? innerText(link).replace(/\s+/g, ' ').trim() : '';
  return text || document.title.replace(/\s*[-–|]\s*LeetCode.*$/i, '').trim();
}

let lastChallenge: Challenge | null = null;

function readChallenge(): Challenge | null {
  const id = slug();
  if (!id) return null;
  const description = findDescription();
  const text = description ? innerText(description).slice(0, MAX_STATEMENT_CHARS) : '';
  // On the editorial / solutions / submissions tabs the statement may not be on the page: keep what we have.
  if (!text.trim() && lastChallenge?.id === id) return lastChallenge;
  const sections = parseLeetCodeStatement(text);
  const title = readTitle() || id;
  lastChallenge = {
    id,
    label: title,
    title: title || firstSentence(sections.description),
    statement: sections.description,
    inputFormat: '',
    outputFormat: '',
    constraints: sections.constraints,
    examples: sections.examples,
  };
  return lastChallenge;
}

// "Hint 1", "Hint 2", ... behind toggles. Only a toggle that is already open (details[open] or
// aria-expanded="true") and whose content is visible is read. Never clicks. Remembered per challenge.
const hintSlots = new Map<string, string[]>();

function readOpenedHints(challengeId: string): string[] {
  return soft(() => {
    const slots = hintSlots.get(challengeId) ?? [];
    const headings = [...document.querySelectorAll('summary, button, div, span, p')].filter(
      (el) => /^Hint\s*[1-9]$/i.test(innerText(el).trim()) && isVisible(el) && !insideEditor(el),
    );
    for (const heading of headings) {
      const n = Number(innerText(heading).trim().match(/\d+/)?.[0]) - 1;
      const box = heading.closest(SEL.hintToggle) ?? heading.parentElement;
      if (!box) continue;
      const open =
        (box as HTMLDetailsElement).open === true ||
        box.getAttribute('aria-expanded') === 'true' ||
        heading.getAttribute('aria-expanded') === 'true';
      if (!open || !isVisible(box)) continue;
      const body = innerText(box).replace(innerText(heading), '').trim().slice(0, MAX_HINT_CHARS);
      if (body) slots[n] = body;
    }
    hintSlots.set(challengeId, slots);
    return slots.filter(Boolean);
  }, []);
}

// The result panel: the candidate selector, else the block around a lone verdict line.
function resultText(): string {
  const panel = visible(SEL.result);
  if (panel) return innerText(panel);
  const node = findText((t) => VERDICT_LINE_RE.test(t.trim()));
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
    const parsed = parseLeetCodeResult(resultText());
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
    for (const button of document.querySelectorAll(SEL.languageButton)) {
      const text = innerText(button).replace(/\s+/g, ' ').trim();
      if (LANGUAGE_BUTTON_RE.test(text) && isVisible(button) && !insideEditor(button)) return text;
    }
    return null;
  }, null);
}

function regions(): Regions {
  return soft(
    () => ({
      problem: findDescription(),
      code: [...document.querySelectorAll(EDITOR_SELECTOR)].find(isVisible) ?? null,
      tests: visible(SEL.result),
    }),
    { problem: null, code: null, tests: null },
  );
}

export const leetcodeAdapter: SiteAdapter = {
  site: 'leetcode',
  isPracticePage: (url) => isLeetCodePracticePath(url.pathname),
  editorSelector: EDITOR_SELECTOR,
  readChallenge: () => soft(readChallenge, null),
  readTestResult,
  readOpenedHints,
  languageFromPage,
  runState,
  regions,
};
