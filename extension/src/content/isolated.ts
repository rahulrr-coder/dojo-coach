// Isolated-world content script. Reads the challenge from the Dojo DOM, receives
// the editor code from the MAIN-world script, and sends a snapshot to the side
// panel whenever something changes. A MutationObserver catches challenge and
// test-result changes even when the URL stays the same.
//
// It reads only what is visible on the page: no hints, no hidden test cases.

import {
  ISOLATED_SOURCE,
  MAIN_SOURCE,
  type DojoSnapshot,
  type IsolatedToMain,
  type PanelMessage,
  type TestResult,
} from '../shared/messages';

// ---- Selectors -------------------------------------------------------------
// TODO(verify on live Dojo): title and statement selectors are heuristics. If the
// side panel shows the wrong text, inspect the page and put the real selector first.
const TITLE_SELECTORS = ['h1', 'h2'];
const STATEMENT_SELECTORS = [
  '[class*="statement" i]',
  '[class*="description" i]',
  '[class*="problem" i]',
  '[class*="question" i]',
  '.markdown-body',
  'article',
];
const EDITOR_SELECTOR = '.monaco-editor';
// Verified on Dojo (CLAUDE.md, 29 Nov): banner reads "You have passed 8/15 tests".
const TEST_RESULT_RE = /You have passed\s*(\d+)\s*\/\s*(\d+)\s*tests?/i;

const DEBOUNCE_MS = 300;
const MAX_STATEMENT_CHARS = 5000;

// ---- Reading the page ------------------------------------------------------
let code: string | null = null;
let lastSentJson = '';
let timer: number | undefined;

function isDojoPage(): boolean {
  return location.pathname.startsWith('/dojo');
}

function insideEditor(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  return !!el?.closest(EDITOR_SELECTOR);
}

function visibleText(el: Element): string {
  return (el as HTMLElement).innerText?.trim() ?? '';
}

function readTitle(): string {
  for (const selector of TITLE_SELECTORS) {
    for (const el of document.querySelectorAll(selector)) {
      const text = visibleText(el);
      if (text && !insideEditor(el)) return text;
    }
  }
  return '';
}

// Longest matching block that is not the editor and does not wrap the editor.
function readStatement(): string {
  let best = '';
  for (const el of document.querySelectorAll(STATEMENT_SELECTORS.join(','))) {
    if (insideEditor(el) || el.querySelector(EDITOR_SELECTOR)) continue;
    const text = visibleText(el);
    if (text.length > best.length) best = text;
  }
  return best.slice(0, MAX_STATEMENT_CHARS);
}

function readTestResult(): TestResult | null {
  const match = document.body.textContent?.match(TEST_RESULT_RE);
  if (!match) return null;
  return { passed: Number(match[1]), total: Number(match[2]), text: match[0] };
}

function buildSnapshot(): DojoSnapshot {
  const title = readTitle();
  return {
    url: location.href,
    // Title is part of the key so a challenge switch without a URL change is detected.
    challengeKey: `${location.pathname}|${title}`,
    title,
    statement: readStatement(),
    code,
    testResult: readTestResult(),
    updatedAt: Date.now(),
  };
}

// ---- Sending to the side panel ---------------------------------------------
function extensionAlive(): boolean {
  return !!chrome.runtime?.id; // false after the extension is reloaded
}

function sendSnapshot(): void {
  if (!isDojoPage()) return;
  if (!extensionAlive()) {
    observer.disconnect();
    return;
  }
  const snapshot = buildSnapshot();
  const { updatedAt: _ignored, ...comparable } = snapshot;
  const json = JSON.stringify(comparable);
  if (json === lastSentJson) return;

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
  const data = event.data as { source?: string; type?: string; code?: unknown } | null;
  if (data?.source !== MAIN_SOURCE || data.type !== 'CODE') return;
  code = typeof data.code === 'string' ? data.code : null;
  scheduleSend();
});

// Editor typing churns the DOM constantly; code changes arrive via postMessage
// instead, so mutations that are only inside the editor are ignored.
const observer = new MutationObserver((mutations) => {
  if (mutations.every((m) => insideEditor(m.target))) return;
  scheduleSend();
});
observer.observe(document.body, { childList: true, subtree: true, characterData: true });

// The side panel asks for the current state when it opens or the tab changes.
chrome.runtime.onMessage.addListener((msg: PanelMessage, _sender, sendResponse) => {
  if (msg?.type !== 'DOJO_GET_SNAPSHOT') return;
  sendResponse(isDojoPage() ? buildSnapshot() : null);
});

requestCode();
scheduleSend();
