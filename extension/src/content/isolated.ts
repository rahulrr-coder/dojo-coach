// Isolated-world content script. Reads the challenge and test result from the
// Dojo DOM, receives the editor code from the MAIN-world script, and sends a
// snapshot to the side panel whenever something changes. A MutationObserver
// catches challenge and test-result changes even when the URL stays the same.
//
// Dojo's class names may be generated, so elements are located by their text.
// It reads only what is visible on the page: no unopened hints, no hidden tests.

import {
  ISOLATED_SOURCE,
  MAIN_SOURCE,
  type Challenge,
  type DojoSnapshot,
  type IsolatedToMain,
  type PageToolbarMessage,
  type PanelMessage,
  type TestCase,
  type TestResult,
} from '../shared/messages';
import { BUILD_ID } from '../shared/build';
import { initOverlay, isInsideOverlay, setCoachState, syncOverlay, toggleOverlay } from './overlay';
import { ATTEMPT_PREFIX, attemptKey, fromSaved, isEdited, isUnlocked, observe, type AttemptState } from '../shared/attempt';
import { isWorkoutPath } from '../shared/paths';
import { languageFromPath, LANGUAGE_LABELS, looksLikeError, normalizeLanguage, type Language } from '../shared/language';
import type { ScanInfo } from './scan';
import {
  extractStatement,
  firstSentence,
  hashText,
  looksLikeHintsView,
  parseOpenedHints,
  parseTestCase,
  splitSections,
} from './parse';

const EDITOR_SELECTOR = '.monaco-editor';
const LABEL_RE = /^Challenge #\d+/;
const TEST_RESULT_RE = /You have passed\s*(\d+)\s*\/\s*(\d+)\s*tests?/i;
// Dojo's extra checks (banned functions and the like) can fail even when every test passes.
const CHECKS_FAILED_RE = /didn[’'`]?t pass all (?:of )?the required checks/i;
const HIDDEN_CASE_TEXT = 'This is a hidden test case';

const DEBOUNCE_MS = 300;
const MAX_STATEMENT_CHARS = 8000;
const ATTEMPT_MS = 400; // must stay above DEBOUNCE_MS so snapshot sends aren't starved

let code: string | null = null;
let monacoLanguage: string | null = null;
let lastSentJson = '';
let timer: number | undefined;

// ---- DOM helpers -----------------------------------------------------------
// Only coding workouts. Other Dojo pages (the belt test in particular) are left alone.
function isWorkoutPage(): boolean {
  return isWorkoutPath(location.pathname);
}

function insideEditor(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  return !!el?.closest(EDITOR_SELECTOR);
}

function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function innerText(el: Element): string {
  return (el as HTMLElement).innerText ?? '';
}

// First visible text node outside the editor that satisfies `test`.
function findText(test: (text: string) => boolean): Text | null {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !test(node.nodeValue ?? '')) continue;
    if (insideEditor(parent) || !isVisible(parent)) continue;
    return node as Text;
  }
  return null;
}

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

// Monaco's language id first, then the workout URL (/dojo/workout/java), else Python.
function currentLanguage(): Language {
  return normalizeLanguage(monacoLanguage) ?? languageFromPath(location.pathname) ?? 'python';
}

function buildSnapshot(): DojoSnapshot {
  const challenge = readChallenge();
  const language = currentLanguage();
  const attempt = challenge ? attempts.get(attemptKey(challenge.id, language)) : undefined;
  return {
    build: BUILD_ID,
    url: location.href,
    // The URL doesn't change between challenges, so the statement hash is the key.
    challengeKey: challenge?.id ?? '',
    challenge,
    code,
    language,
    testResult: readTestResult(),
    attempt: { edited: isEdited(attempt, code, language), unlocked: isUnlocked(attempt, code, language) },
    openedHints: readOpenedHints(challenge?.id ?? ''),
    updatedAt: Date.now(),
  };
}

// ---- Try it first ----------------------------------------------------------
// Watches for the student's own code being run. Only `starter` and `unlocked` are saved.
const attempts = new Map<string, AttemptState>();
const loadingAttempts = new Set<string>();
let lastAttemptStatus = '';

function loadAttempt(key: string): void {
  if (loadingAttempts.has(key)) return;
  loadingAttempts.add(key);
  void chrome.storage.local.get(key).then((stored) => {
    attempts.set(key, fromSaved(stored[key]));
    loadingAttempts.delete(key);
  });
}

// "Start over" in the panel removes the saved state; drop our copy too, so the
// problem is locked again until the student edits and runs their own code.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !extensionAlive()) return;
  for (const [key, change] of Object.entries(changes)) {
    if (key.startsWith(ATTEMPT_PREFIX) && change.newValue === undefined) attempts.delete(key);
  }
});

function trackAttempt(): void {
  if (!extensionAlive()) {
    window.clearInterval(attemptTimer);
    return;
  }
  if (!isWorkoutPage()) return;
  const challenge = readChallenge();
  if (!challenge) return;
  const language = currentLanguage();
  const key = attemptKey(challenge.id, language);
  const before = attempts.get(key);
  if (!before) return loadAttempt(key);

  const match = document.body.textContent?.match(TEST_RESULT_RE);
  const running = !!match && Number(match[2]) === 0;
  const checksFailed = !running && !!document.body.textContent?.match(CHECKS_FAILED_RE);
  const score = match && !running ? `${match[1]}/${match[2]}${checksFailed ? '!' : ''}` : '';
  const state = observe(before, { code, language, running, score, now: Date.now() });
  attempts.set(key, state);
  if (state.starter !== before.starter || state.unlocked !== before.unlocked) {
    void chrome.storage.local.set({ [key]: { starter: state.starter, unlocked: state.unlocked } });
  }

  const failing = !!match && !running && (Number(match[1]) < Number(match[2]) || checksFailed);
  const open = isUnlocked(state, code, language);
  setCoachState({ locked: !open, failedRun: open && failing && state.runs ? `${key}#${state.runs}` : '' });
  const status = `${key}|${isEdited(state, code, language)}|${open}`;
  if (status !== lastAttemptStatus) {
    lastAttemptStatus = status;
    scheduleSend();
  }
}

// ---- Sending to the side panel ---------------------------------------------
function extensionAlive(): boolean {
  return !!chrome.runtime?.id; // false after the extension is reloaded
}

function sendSnapshot(): void {
  if (!isWorkoutPage()) {
    lastSentJson = ''; // so returning to a workout sends a fresh snapshot
    return;
  }
  if (!extensionAlive()) {
    observer.disconnect();
    return;
  }
  const snapshot = buildSnapshot();
  const { updatedAt: _ignored, ...comparable } = snapshot;
  const json = JSON.stringify(comparable);
  if (json === lastSentJson) return; // e.g. only a timer ticked

  const challengeChanged = !lastSentJson || JSON.parse(lastSentJson).challengeKey !== snapshot.challengeKey;
  lastSentJson = json;
  if (challengeChanged) requestCode(); // Dojo may have swapped the editor model

  const msg: PanelMessage = { type: 'DOJO_SNAPSHOT', snapshot };
  // Rejects when the side panel is closed; that's fine, it asks again on open.
  chrome.runtime.sendMessage(msg).catch(() => {});
}

function scheduleSend(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(sendSnapshot, DEBOUNCE_MS);
}

function requestCode(): void {
  const msg: IsolatedToMain = { source: ISOLATED_SOURCE, type: 'REQUEST_CODE' };
  window.postMessage(msg, window.location.origin);
}

// ---- Wiring ----------------------------------------------------------------
window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window) return;
  const data = event.data as { source?: string; type?: string; code?: unknown; language?: unknown } | null;
  if (data?.source !== MAIN_SOURCE || data.type !== 'CODE' || !isWorkoutPage()) return;
  code = typeof data.code === 'string' ? data.code : null;
  monacoLanguage = typeof data.language === 'string' ? data.language : null;
  scheduleSend();
});

// Editor typing churns the DOM constantly; code changes arrive via postMessage
// instead, so mutations that are only inside the editor are ignored.
const observer = new MutationObserver((mutations) => {
  syncOverlay();
  if (!isWorkoutPage()) return;
  // Ignore the editor's own churn and anything inside our overlay, or its animation would loop.
  if (mutations.every((m) => insideEditor(m.target) || isInsideOverlay(m.target))) return;
  scheduleSend();
});
observer.observe(document.body, { childList: true, subtree: true, characterData: true });

chrome.runtime.onMessage.addListener((msg: PanelMessage | PageToolbarMessage, _sender, sendResponse) => {
  if (msg?.type === 'DOJO_GET_SNAPSHOT') {
    sendResponse(isWorkoutPage() ? buildSnapshot() : null);
  } else if (msg?.type === 'TOGGLE_OVERLAY') {
    toggleOverlay(); // does nothing outside /dojo/workout
  }
});

// ---- Sweep info ------------------------------------------------------------
// The three boxes the sweep points at, and the real facts for its log.
function findRegions(): ScanInfo['regions'] {
  const label = findLabel();
  const banner = findText((t) => /You have passed/i.test(t))?.parentElement ?? null;
  const editor = [...document.querySelectorAll(EDITOR_SELECTOR)].find(isVisible) ?? null;
  return { problem: label ? findLeftPane(label.el) : null, code: editor, tests: banner };
}

function scanInfo(): ScanInfo {
  const snap = buildSnapshot();
  const c = snap.challenge;
  const sections = c ? [c.statement, c.inputFormat, c.outputFormat, c.constraints, c.examples].filter((x) => x.trim()).length : 0;
  const facts: string[] = [];
  if (c) facts.push(`› problem ${c.label} · ${sections} ${sections === 1 ? 'section' : 'sections'}`);
  const lines = snap.code ? snap.code.split('\n').length : 0;
  facts.push(`› code ${LANGUAGE_LABELS[snap.language]} · ${lines} ${lines === 1 ? 'line' : 'lines'}`);
  const r = snap.testResult;
  if (r) {
    const sc = r.selectedCase;
    const kind = sc?.compilerMessage
      ? 'compile error'
      : sc?.hidden
        ? 'hidden case'
        : sc && looksLikeError(sc.output)
          ? 'runtime error'
          : r.checksFailed
            ? 'required check failed'
            : r.passed === r.total
            ? 'all passing'
            : 'wrong output';
    facts.push(`› tests ${r.passed}/${r.total} · ${kind}`);
  } else {
    facts.push('› tests not run yet');
  }
  facts.push('✓ ready');
  return { key: snap.challengeKey, regions: findRegions(), facts };
}

initOverlay(scanInfo);
const attemptTimer = window.setInterval(trackAttempt, ATTEMPT_MS);

requestCode();
scheduleSend();
