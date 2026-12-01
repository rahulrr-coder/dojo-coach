// Runs in the page's own JS context (world: MAIN) so it can see window.monaco,
// which the isolated content script cannot. It only reads the editor; it never
// writes to it. Code is sent to the isolated script with window.postMessage.
//
// It reads the editor only on /dojo/workout pages. Anywhere else (the belt test
// in particular) the poller is stopped and only the URL path is watched.

import { ISOLATED_SOURCE, MAIN_SOURCE, type MainToIsolated } from '../shared/messages';
import { isWorkoutPath } from '../shared/paths';

interface MonacoLike {
  editor?: { getModels?: () => Array<{ getValue: () => string }> };
}

const POLL_MS = 500;
const PATH_CHECK_MS = 1000;
let lastCode: string | null | undefined; // undefined = nothing sent yet
let pollId: number | undefined;

function onWorkout(): boolean {
  return isWorkoutPath(location.pathname);
}

function readCode(): string | null {
  try {
    const monaco = (window as unknown as { monaco?: MonacoLike }).monaco;
    const model = monaco?.editor?.getModels?.()[0];
    return model ? model.getValue() : null;
  } catch {
    return null;
  }
}

function send(code: string | null): void {
  const msg: MainToIsolated = { source: MAIN_SOURCE, type: 'CODE', code };
  window.postMessage(msg, window.location.origin);
}

// Polling catches typing, pasting, and Dojo swapping in a new model when the
// challenge changes, without depending on Monaco's event API. Only changes are sent.
function check(force = false): void {
  if (!onWorkout()) return;
  const code = readCode();
  if (force || code !== lastCode) {
    lastCode = code;
    send(code);
  }
}

function startPolling(): void {
  if (pollId !== undefined) return;
  pollId = window.setInterval(() => check(), POLL_MS);
  check(true);
}

function stopPolling(): void {
  if (pollId === undefined) return;
  window.clearInterval(pollId);
  pollId = undefined;
  lastCode = undefined;
}

// Dojo is a single-page app, so the path can change without a reload.
function syncWithPath(): void {
  if (onWorkout()) startPolling();
  else stopPolling();
}

// The isolated script may load after us; it asks for the current code on start.
function onMessage(event: MessageEvent): void {
  if (event.source !== window) return;
  const data = event.data as { source?: string; type?: string } | null;
  if (data?.source === ISOLATED_SOURCE && data.type === 'REQUEST_CODE') check(true);
}

// After an extension reload the background injects us again into open tabs;
// stop the previous copy so only one poller runs.
const page = window as unknown as { __dojoCoachMainStop?: () => void };
page.__dojoCoachMainStop?.();
window.addEventListener('message', onMessage);
const pathCheckId = window.setInterval(syncWithPath, PATH_CHECK_MS);
page.__dojoCoachMainStop = () => {
  stopPolling();
  window.clearInterval(pathCheckId);
  window.removeEventListener('message', onMessage);
};
syncWithPath();
