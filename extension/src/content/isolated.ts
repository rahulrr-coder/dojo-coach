// Isolated-world content script (all three sites). The site adapter (content/sites/*) reads the
// challenge and test result from the page's DOM; this script keeps the generic parts: it receives the
// editor code from the MAIN-world script, watches changes with a MutationObserver, tracks "try it
// first", and sends a snapshot to the panel whenever something changes, even when the URL stays the
// same. It acts only on practice pages (hard rule 7) and never clicks anything on the page.

import {
  ISOLATED_SOURCE,
  MAIN_SOURCE,
  type Challenge,
  type DojoSnapshot, // the name stayed; it now means "a snapshot of any supported site"
  type IsolatedToMain,
  type PageToolbarMessage,
  type PanelMessage,
} from '../shared/messages';
import { BUILD_ID } from '../shared/build';
import { initOverlay, isInsideOverlay, setCoachState, syncOverlay, toggleOverlay } from './overlay';
import { ATTEMPT_PREFIX, attemptKey, fromSaved, isEdited, isUnlocked, observe, type AttemptState } from '../shared/attempt';
import { LANGUAGE_LABELS, looksLikeError, resolveLanguage, type Language } from '../shared/language';
import type { ScanInfo } from './scan';
import { buildProbeReport, PROBE_ENABLED, PROBE_SOURCE } from './probe';
import { adapterFor } from './sites';
import { insideEditor } from './sites/dom';

// The manifest only injects us on the three supported hosts, so an adapter always exists.
const adapter = adapterFor(location)!;

const DEBOUNCE_MS = 300;
const ATTEMPT_MS = 400; // must stay above DEBOUNCE_MS so snapshot sends aren't starved

let code: string | null = null;
let monacoLanguage: string | null = null;
let lastSentJson = '';
let timer: number | undefined;

// Hard rule 7 lives in the adapter: anything that isn't a practice page is left completely alone.
function isPracticePage(): boolean {
  return adapter.isPracticePage(new URL(location.href));
}

// Every storage key is built from the challenge id, so the "<site>:" prefix added here separates
// problems on different sites automatically. (The adapter's own id is the raw hash / URL slug.)
function prefixed(challenge: Challenge | null): Challenge | null {
  return challenge ? { ...challenge, id: `${adapter.site}:${challenge.id}` } : null;
}

function currentLanguage(): { language: Language; supported: boolean } {
  return resolveLanguage(monacoLanguage, adapter.languageFromPage(), adapter.site);
}

function buildSnapshot(): DojoSnapshot {
  const raw = adapter.readChallenge();
  const challenge = prefixed(raw);
  const { language, supported } = currentLanguage();
  const attempt = challenge ? attempts.get(attemptKey(challenge.id, language)) : undefined;
  return {
    build: BUILD_ID,
    site: adapter.site,
    url: location.href,
    // The URL doesn't change between Dojo challenges, so the statement hash is the key.
    challengeKey: challenge?.id ?? '',
    challenge,
    code,
    language,
    languageSupported: supported,
    testResult: adapter.readTestResult(),
    attempt:
      adapter.readsCode === false
        ? { edited: !!attempt?.unlocked, unlocked: !!attempt?.unlocked }
        : { edited: isEdited(attempt, code, language), unlocked: isUnlocked(attempt, code, language) },
    openedHints: adapter.readOpenedHints(raw?.id ?? ''),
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
  if (!isPracticePage()) return;
  const challenge = prefixed(adapter.readChallenge());
  if (!challenge) return;
  const { language } = currentLanguage();
  const key = attemptKey(challenge.id, language);
  const before = attempts.get(key);
  if (!before) return loadAttempt(key);

  // The adapter says whether the tests are running and what the last finished score was. null = it
  // can't tell (a site whose runs we can't detect): then the gate opens as soon as the code differs
  // from the starter, since "ran their own code" can't be observed.
  const run = adapter.runState();
  const state = observe(before, { code, language, running: run?.running ?? false, score: run?.score ?? '', now: Date.now() });
  if (!run && isEdited(state, code, language)) state.unlocked = true;
  // No editor access (HackerRank): the first finished run of their own counts as trying it first.
  const noCode = adapter.readsCode === false;
  if (noCode && state.runs > 0) state.unlocked = true;
  attempts.set(key, state);
  if (state.starter !== before.starter || state.unlocked !== before.unlocked) {
    void chrome.storage.local.set({ [key]: { starter: state.starter, unlocked: state.unlocked } });
  }

  // "p/t" with a trailing "!" when a required check failed.
  const score = /^(\d+)\/(\d+)(!?)$/.exec(run?.score ?? '');
  const failing = !!score && (Number(score[1]) < Number(score[2]) || !!score[3]);
  const open = noCode ? state.unlocked : isUnlocked(state, code, language);
  setCoachState({ locked: !open, failedRun: open && failing && state.runs ? `${key}#${state.runs}` : '' });
  const status = `${key}|${noCode ? state.unlocked : isEdited(state, code, language)}|${open}`;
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
  if (!isPracticePage()) {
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
  if (data?.source !== MAIN_SOURCE || data.type !== 'CODE' || !isPracticePage()) return;
  code = typeof data.code === 'string' ? data.code : null;
  monacoLanguage = typeof data.language === 'string' ? data.language : null;
  scheduleSend();
});

// Editor typing churns the DOM constantly; code changes arrive via postMessage
// instead, so mutations that are only inside the editor are ignored.
const observer = new MutationObserver((mutations) => {
  syncOverlay();
  if (!isPracticePage()) return;
  // Ignore the editor's own churn and anything inside our overlay, or its animation would loop.
  if (mutations.every((m) => insideEditor(m.target, adapter.editorSelector) || isInsideOverlay(m.target))) return;
  scheduleSend();
});
observer.observe(document.body, { childList: true, subtree: true, characterData: true });

// Demo builds only: `window.postMessage({ source: 'dojo-coach-probe' }, '*')` in the console prints what the
// adapter found (see content/probe.ts). Console only; nothing is stored or sent.
if (PROBE_ENABLED) {
  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window || (event.data as { source?: string } | null)?.source !== PROBE_SOURCE) return;
    const practice = isPracticePage();
    const report = buildProbeReport({
      site: adapter.site,
      practice,
      snapshot: practice ? buildSnapshot() : null,
      monacoLanguage,
      pageLanguage: practice ? adapter.languageFromPage() : null,
      run: practice ? adapter.runState() : null,
      regions: practice ? adapter.regions() : null,
    });
    console.table(report);
  });
}

chrome.runtime.onMessage.addListener((msg: PanelMessage | PageToolbarMessage, _sender, sendResponse) => {
  if (msg?.type === 'DOJO_GET_SNAPSHOT') {
    sendResponse(isPracticePage() ? buildSnapshot() : null);
  } else if (msg?.type === 'TOGGLE_OVERLAY') {
    toggleOverlay(); // does nothing outside a practice page
  }
});

// ---- Sweep info ------------------------------------------------------------
// The three boxes the sweep points at (from the adapter), and the real facts for its log.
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
  return { key: snap.challengeKey, regions: adapter.regions(), facts };
}

initOverlay(scanInfo);
const attemptTimer = window.setInterval(trackAttempt, ATTEMPT_MS);

requestCode();
scheduleSend();
