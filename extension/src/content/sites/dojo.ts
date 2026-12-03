// The Dojo adapter (kalvium.community/dojo/workout/*). Everything Dojo-specific that used to live in
// isolated.ts is here, unchanged: the "Challenge #" label, the left pane, the Hints panel, "You have
// passed X/Y tests", the required checks line, the compiler message and the hidden-case text.
//
// Dojo's class names may be generated, so elements are located by their text. It reads only what is
// visible on the page: no unopened hints, no hidden tests, and it never clicks anything.

import type { Challenge, TestCase, TestResult } from '../../shared/messages';
import { isWorkoutPath } from '../../shared/paths';
import { languageFromPath } from '../../shared/language';
import {
  extractStatement,
  firstSentence,
  hashText,
  looksLikeHintsView,
  parseOpenedHints,
  parseTestCase,
  splitSections,
} from '../parse';
import { EDITOR_SELECTOR, findText, innerText, insideEditor, isVisible } from './dom';
import type { Regions, RunState, SiteAdapter } from './types';

const LABEL_RE = /^Challenge #\d+/;
const TEST_RESULT_RE = /You have passed\s*(\d+)\s*\/\s*(\d+)\s*tests?/i;
// Dojo's extra checks (banned functions and the like) can fail even when every test passes.
const CHECKS_FAILED_RE = /didn[’'`]?t pass all (?:of )?the required checks/i;
const HIDDEN_CASE_TEXT = 'This is a hidden test case';
const MAX_STATEMENT_CHARS = 8000;

// ---- Challenge -------------------------------------------------------------
// Cached because Dojo's timers mutate the DOM every second.
let cachedLabel: Element | null = null;
let cachedPane: Element | null = null;

function findLabel(): { el: Element; text: string } | null {
  const cachedMatch = cachedLabel?.isConnected ? cachedLabel.textContent?.trim().match(LABEL_RE) : null;
  if (cachedLabel && cachedMatch) return { el: cachedLabel, text: cachedMatch[0] };

  // React renders `Challenge #{n}` as two text nodes ("Challenge #", "1"), so
  // match on the parent element's whole text, not on a single text node.
  const node = findText((t) => t.includes('Challenge #'));
  const el = node?.parentElement;
  const match = el?.textContent?.trim().match(LABEL_RE);
  if (!el || !match) return null;
  cachedLabel = el;
  cachedPane = null;
  return { el, text: match[0] };
}

// The left pane is the highest ancestor of the label that doesn't also hold the
// editor. If Monaco isn't on the page yet, stop once the problem text is included.
function findLeftPane(label: Element): Element {
  if (cachedPane?.isConnected && cachedPane.contains(label)) return cachedPane;
  const editorPresent = !!document.querySelector(EDITOR_SELECTOR);
  let pane: Element = label;
  for (let el = label.parentElement; el && el !== document.body; el = el.parentElement) {
    if (editorPresent) {
      if (el.querySelector(EDITOR_SELECTOR)) break;
      pane = el;
    } else {
      pane = el;
      if (innerText(el).includes('Input Format')) break;
    }
  }
  cachedPane = pane;
  return pane;
}

let lastChallenge: Challenge | null = null;

function readChallenge(): Challenge | null {
  const label = findLabel();
  if (!label) return null;
  const pane = findLeftPane(label.el);
  const paneText = innerText(pane);
  // If the Hints tab replaces the description, keep the challenge we already read
  // instead of treating the hint text as a new challenge.
  if (lastChallenge && lastChallenge.label === label.text && looksLikeHintsView(paneText)) return lastChallenge;
  const statement = extractStatement(paneText, label.text).slice(0, MAX_STATEMENT_CHARS);
  const sections = splitSections(statement);
  lastChallenge = {
    id: hashText(statement),
    label: label.text,
    title: `${label.text}: ${firstSentence(sections.description)}`,
    statement: sections.description,
    inputFormat: sections.inputFormat,
    outputFormat: sections.outputFormat,
    constraints: sections.constraints,
    examples: sections.examples,
  };
  return lastChallenge;
}

// ---- Opened hints ----------------------------------------------------------
// Reads only hint text that is already visible. It never clicks "View Hint" or
// any other button. The Hints tab may not be rendered while another tab is
// selected, so the hints seen are remembered per challenge.
const hintSlots = new Map<string, string[]>(); // challenge id -> hint text by slot (Hint 1..3)

function findHintsRegion(): string | null {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !(node.nodeValue ?? '').includes('Hint')) continue;
    if (insideEditor(parent) || !isVisible(parent)) continue;
    if (!/^Hint\s*1\b/i.test(parent.textContent?.trim() ?? '')) continue;
    // Smallest ancestor that holds all three hint headings, without reaching the editor.
    let region: Element = parent;
    for (let el: Element | null = parent, i = 0; el && el !== document.body && i < 8; el = el.parentElement, i++) {
      if (el.querySelector(EDITOR_SELECTOR)) break;
      region = el;
      const text = innerText(el);
      if (/Hint\s*2\b/i.test(text) && /Hint\s*3\b/i.test(text)) break;
    }
    return innerText(region);
  }
  return null;
}

function readOpenedHints(challengeId: string): string[] {
  if (!challengeId) return [];
  const slots = hintSlots.get(challengeId) ?? [];
  const region = findHintsRegion();
  if (region) {
    for (const { n, text } of parseOpenedHints(region)) slots[n - 1] = text;
    hintSlots.set(challengeId, slots);
  }
  return slots.filter(Boolean);
}

// ---- Test result -----------------------------------------------------------
function hasLine(text: string, label: string): boolean {
  return text.split('\n').some((line) => line.trim().replace(/:$/, '').toLowerCase() === label);
}

// The selected test-case tab is the only one visible.
function readSelectedCase(): TestCase | null {
  if (findText((t) => t.includes(HIDDEN_CASE_TEXT))) {
    return { hidden: true, input: '', expectedOutput: '', output: '', compilerMessage: '' };
  }
  const expected = findText((t) => t.trim().replace(/:$/, '').toLowerCase() === 'expected output');
  for (let el = expected?.parentElement ?? null; el && el !== document.body; el = el.parentElement) {
    const text = innerText(el);
    if (hasLine(text, 'input') && hasLine(text, 'output')) {
      return { hidden: false, ...parseTestCase(text) };
    }
  }
  return null;
}

function readTestResult(): TestResult | null {
  const match = document.body.textContent?.match(TEST_RESULT_RE);
  // Dojo shows "You have passed 0/0 tests" while a run is in progress; skip it.
  if (!match || Number(match[2]) === 0) return null;
  return {
    passed: Number(match[1]),
    total: Number(match[2]),
    text: match[0],
    checksFailed: readChecksFailed(),
    selectedCase: readSelectedCase(),
  };
}

// Dojo's "Your code didn't pass all the required checks" line (with any reason next to it), or ''.
function readChecksFailed(): string {
  const node = findText((t) => CHECKS_FAILED_RE.test(t));
  if (!node) return '';
  const own = node.parentElement?.textContent ?? '';
  const block = node.parentElement?.parentElement?.textContent ?? '';
  // The surrounding block may name the banned function; use it only if it stays short.
  const text = block.length <= 300 && !TEST_RESULT_RE.test(block) ? block : own;
  return text.replace(/\s+/g, ' ').trim();
}

// "0/0" while the tests run, then "passed/total" (with "!" when a required check failed).
function runState(): RunState {
  const text = document.body.textContent ?? '';
  const match = text.match(TEST_RESULT_RE);
  const running = !!match && Number(match[2]) === 0;
  const checksFailed = !running && CHECKS_FAILED_RE.test(text);
  const score = match && !running ? `${match[1]}/${match[2]}${checksFailed ? '!' : ''}` : '';
  return { running, score };
}

// ---- Scan regions ----------------------------------------------------------
function regions(): Regions {
  const label = findLabel();
  const banner = findText((t) => /You have passed/i.test(t))?.parentElement ?? null;
  const editor = [...document.querySelectorAll(EDITOR_SELECTOR)].find(isVisible) ?? null;
  return { problem: label ? findLeftPane(label.el) : null, code: editor, tests: banner };
}

export const dojoAdapter: SiteAdapter = {
  site: 'dojo',
  isPracticePage: (url) => isWorkoutPath(url.pathname),
  editorSelector: EDITOR_SELECTOR,
  readChallenge,
  readTestResult,
  readOpenedHints,
  // Dojo runs one workout per language, /dojo/workout/<language>.
  languageFromPage: () => languageFromPath(location.pathname),
  runState,
  regions,
};
