// Everything Dojo Coach draws on the Dojo page lives here, inside ONE closed shadow root
// on #dojo-coach-root: the frosted panel frame (backing div + extension iframe).
// Only active on /dojo/workout pages. See docs/REDESIGN.md.

import { HOST_SOURCE, type HostViewMessage, type LayoutView } from '../shared/messages';
import { parseLayoutMessage } from '../shared/layoutMessage';
import { fullBox, pillBox, type Box } from '../shared/overlayGeometry';
import { isWorkoutPath } from '../shared/paths';

export const ROOT_ID = 'dojo-coach-root';
const EDITOR_SELECTOR = '.monaco-editor';

const CSS = `
:host { all: initial; }
.frame {
  position: fixed; z-index: 2147483000; display: none; overflow: hidden;
  border-radius: 22px; border: 1px solid rgba(255,255,255,.08);
  box-shadow: 0 24px 80px rgba(0,0,0,.45);
  transform-origin: top right;
  transition: left .25s ease, top .25s ease, width .25s ease, height .25s ease, border-radius .25s ease;
}
.frame.open { display: block; }
.frame.pill { border-radius: 18px; }
.backing { position: absolute; inset: 0; backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%); }
iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: transparent; color-scheme: dark; }
.grow { animation: grow 550ms cubic-bezier(.2,.8,.2,1) both; }
.shrink { animation: shrink 350ms cubic-bezier(.4,0,1,1) both; }
.pill-in { animation: pill-in 450ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes grow { from { opacity: 0; transform: translate(30px,-30px) scale(.55); filter: blur(10px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes shrink { from { opacity: 1; transform: none; filter: none; } to { opacity: 0; transform: translate(30px,-30px) scale(.55); filter: blur(10px); } }
@keyframes pill-in { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .frame { transition: none; }
  .grow, .pill-in { animation: fade 150ms linear both; }
  .shrink { animation: none; }
}
`;

let host: HTMLDivElement | null = null;
let frame: HTMLDivElement | null = null;
let iframe: HTMLIFrameElement | null = null;
let view: LayoutView = 'closed';
let raf = 0;
let listening = false;

const extensionOrigin = () => new URL(chrome.runtime.getURL('')).origin;
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function isInsideOverlay(node: Node | null): boolean {
  return !!host && !!node && (node === host || host.contains(node));
}

function editorBox(): Box | null {
  for (const el of document.querySelectorAll(EDITOR_SELECTOR)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { left: r.left, top: r.top, width: r.width, height: r.height };
  }
  return null;
}

function applyBox(box: Box): void {
  if (!frame) return;
  frame.style.left = `${box.left}px`;
  frame.style.top = `${box.top}px`;
  frame.style.width = `${box.width}px`;
  frame.style.height = `${box.height}px`;
}

// Recomputes every position that depends on the page layout.
function reposition(): void {
  raf = 0;
  if (!frame || view === 'closed') return;
  const vp = { width: window.innerWidth, height: window.innerHeight };
  const editor = editorBox();
  applyBox(view === 'pill' ? pillBox(editor, vp) : fullBox(editor, vp));
}

export function scheduleReposition(): void {
  if (!raf) raf = window.requestAnimationFrame(reposition);
}

function tellApp(next: 'full' | 'closed'): void {
  const msg: HostViewMessage = { source: HOST_SOURCE, type: 'VIEW', view: next };
  iframe?.contentWindow?.postMessage(msg, '*');
}

function ensureHost(): void {
  if (host) return;
  document.getElementById(ROOT_ID)?.remove(); // a stale copy left by a reloaded extension
  host = document.createElement('div');
  host.id = ROOT_ID;
  host.style.cssText = 'position:fixed;inset:0;width:0;height:0;z-index:2147483000;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = CSS;
  frame = document.createElement('div');
  frame.className = 'frame';
  const backing = document.createElement('div');
  backing.className = 'backing';
  iframe = document.createElement('iframe');
  iframe.title = 'Dojo Coach';
  iframe.src = chrome.runtime.getURL('sidepanel.html?mode=overlay');
  frame.append(backing, iframe);
  shadow.append(style, frame);
  document.documentElement.append(host);

  if (!listening) {
    listening = true;
    window.addEventListener('message', onMessage);
    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, true);
  }
}

function onMessage(event: MessageEvent): void {
  const msg = parseLayoutMessage(event, extensionOrigin(), iframe?.contentWindow);
  if (msg) setView(msg.view);
}

export function getView(): LayoutView {
  return view;
}

export function setView(next: LayoutView): void {
  if (next === view || !isWorkoutPath(location.pathname)) return;
  ensureHost();
  if (!frame) return;
  const from = view;
  view = next;
  frame.classList.remove('grow', 'shrink', 'pill-in');

  if (next === 'closed') {
    const hide = () => {
      if (view === 'closed') frame?.classList.remove('open', 'pill');
    };
    if (reducedMotion()) hide();
    else {
      frame.classList.add('shrink');
      frame.addEventListener('animationend', hide, { once: true });
    }
    tellApp('closed');
    return;
  }

  frame.classList.toggle('pill', next === 'pill');
  if (from === 'closed') {
    reposition();
    frame.classList.add('open', next === 'pill' ? 'pill-in' : 'grow');
    if (next === 'full') tellApp('full');
  } else if (next === 'pill') {
    reposition();
    frame.classList.add('pill-in');
  } else {
    reposition();
    frame.classList.add('grow');
  }
}

export function toggleOverlay(): void {
  if (!isWorkoutPath(location.pathname)) return;
  setView(view === 'closed' ? 'full' : 'closed');
}

export function destroyOverlay(): void {
  window.cancelAnimationFrame(raf);
  raf = 0;
  host?.remove();
  document.getElementById(ROOT_ID)?.remove();
  host = frame = iframe = null;
  view = 'closed';
  if (listening) {
    listening = false;
    window.removeEventListener('message', onMessage);
    window.removeEventListener('resize', scheduleReposition);
    window.removeEventListener('scroll', scheduleReposition, true);
  }
}

// Called every ~500 ms and on DOM changes: tears down when we leave a workout
// (SPA navigation) or the extension context died (reloaded extension).
export function syncOverlay(): void {
  if (!chrome.runtime?.id || !isWorkoutPath(location.pathname)) {
    destroyOverlay();
    return;
  }
  if (view !== 'closed') scheduleReposition();
}

export function initOverlay(): void {
  document.getElementById(ROOT_ID)?.remove(); // a stale copy left by a reloaded extension
  window.setInterval(syncOverlay, 500);
}
