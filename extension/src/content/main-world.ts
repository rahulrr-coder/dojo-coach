// Runs in the page's own JS context (world: MAIN) so it can see window.monaco,
// which the isolated content script cannot. It only reads the editor; it never
// writes to it. Code is sent to the isolated script with window.postMessage.

import { ISOLATED_SOURCE, MAIN_SOURCE, type MainToIsolated } from '../shared/messages';

interface MonacoLike {
  editor?: { getModels?: () => Array<{ getValue: () => string }> };
}

const POLL_MS = 500;
let lastCode: string | null | undefined; // undefined = nothing sent yet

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
  const code = readCode();
  if (force || code !== lastCode) {
    lastCode = code;
    send(code);
  }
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
const intervalId = window.setInterval(() => check(), POLL_MS);
page.__dojoCoachMainStop = () => {
  window.clearInterval(intervalId);
  window.removeEventListener('message', onMessage);
};
check(true);
