// Everything Dojo Coach draws on the Dojo page lives here, inside ONE closed shadow root
// on #dojo-coach-root: the frosted panel frame (backing div + extension iframe).
// Only active on practice pages of the supported sites (hard rule 7). See docs/REDESIGN.md.

import { HOST_SOURCE, type HostViewMessage, type LayoutView } from '../shared/messages';
import { parseLayoutMessage } from '../shared/layoutMessage';
import { fullBox, pillBox, type Box } from '../shared/overlayGeometry';
import { isPracticeUrl, siteForHost } from '../shared/paths';
import type { Site } from '../shared/site';
import { isSkinOverride, overlayVars, SKIN_OVERRIDE_KEY, skinFor, type Skin, type SkinOverride } from '../shared/skins';
import { reducedMotion as scanReduced, runScan, type ScanInfo } from './scan';

export const ROOT_ID = 'dojo-coach-root';
const EDITOR_SELECTOR = '.monaco-editor';

const CSS = `
:host { all: initial; --dc-ink: #0E0D13; --dc-accent: #EF3837; --dc-second: #F0B847; --dc-on-accent: #FFFFFF; }
.frame {
  position: fixed; z-index: 2147483000; display: none; overflow: hidden;
  border-radius: 22px; border: 1px solid rgba(255,255,255,.08);
  box-shadow: 0 2px 0 rgba(255,255,255,.04) inset, 0 28px 90px rgba(0,0,0,.55), 0 0 0 1px color-mix(in srgb, var(--dc-second) 14%, transparent), 0 0 48px color-mix(in srgb, var(--dc-accent) 10%, transparent);
  transform-origin: top right;
  transition: left .25s ease, top .25s ease, width .25s ease, height .25s ease, border-radius .25s ease;
}
.frame.open { display: block; }
.frame.pill { border-radius: 18px; }
.backing { position: absolute; inset: 0; background: color-mix(in srgb, var(--dc-ink) 94%, transparent); backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%); }
iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: transparent; color-scheme: dark; }
.grow { animation: grow 520ms cubic-bezier(.2,1.25,.35,1) both; }
/* Gold corner marks: snap in when the panel opens, then settle to a faint glow. */
.corner { position: absolute; z-index: 2; width: 26px; height: 26px; pointer-events: none; border: 0 solid var(--dc-second); opacity: .35;
  filter: drop-shadow(0 0 6px color-mix(in srgb, var(--dc-second) 60%, transparent)); }
.corner.tl { top: 7px; left: 7px; border-top-width: 2px; border-left-width: 2px; border-top-left-radius: 16px; --x: -10px; --y: -10px; }
.corner.tr { top: 7px; right: 7px; border-top-width: 2px; border-right-width: 2px; border-top-right-radius: 16px; --x: 10px; --y: -10px; }
.corner.bl { bottom: 7px; left: 7px; border-bottom-width: 2px; border-left-width: 2px; border-bottom-left-radius: 16px; --x: -10px; --y: 10px; }
.corner.br { bottom: 7px; right: 7px; border-bottom-width: 2px; border-right-width: 2px; border-bottom-right-radius: 16px; --x: 10px; --y: 10px; }
.frame.pill .corner { display: none; }
.grow .corner { animation: corner-pop 900ms cubic-bezier(.2,1.4,.4,1) 120ms both; }
@keyframes corner-pop { 0% { opacity: 0; transform: translate(var(--x), var(--y)) scale(1.6); } 45% { opacity: 1; transform: none; } 100% { opacity: .35; transform: none; } }
.shrink { animation: shrink 350ms cubic-bezier(.4,0,1,1) both; }
.pill-in { animation: pill-in 450ms cubic-bezier(.2,.8,.2,1) both; }
@keyframes grow { from { opacity: 0; transform: translate(24px,-16px) scale(.82); filter: blur(8px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes shrink { from { opacity: 1; transform: none; filter: none; } to { opacity: 0; transform: translate(30px,-30px) scale(.55); filter: blur(10px); } }
@keyframes pill-in { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: none; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
/* auto icon */
.dc-icon { position: fixed; z-index: 2147483000; display: none; width: 44px; height: 44px; }
.dc-icon.show { display: block; }
.dc-icon > button {
  all: unset; box-sizing: border-box; position: relative; width: 44px; height: 44px; border-radius: 50%; cursor: pointer;
  background: var(--dc-ink); border: 1px solid rgba(255,255,255,.12); display: flex; align-items: center; justify-content: center;
  box-shadow: 0 6px 24px rgba(0,0,0,.4); animation: icon-pop 400ms cubic-bezier(.2,.8,.2,1) both;
}
.dc-icon > button:focus-visible { outline: 2px solid var(--dc-second); outline-offset: 3px; }
.dc-icon svg { width: 24px; height: 24px; display: block; }
.dc-icon .dot { position: absolute; top: 5px; right: 5px; width: 9px; height: 9px; border-radius: 50%; background: var(--dc-second); box-shadow: 0 0 0 2px var(--dc-ink); }
.dc-icon > button::after {
  content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--dc-accent) 55%, transparent);
  animation: icon-ring 2s ease-out 400ms infinite; pointer-events: none;
}
/* "Stuck?" popup: only after the student's own run fails. */
.dc-icon .tag {
  position: absolute; right: 54px; top: 2px; display: none; align-items: center; gap: 4px; white-space: nowrap;
  font: 600 14px/1 'Space Grotesk', Inter, system-ui, sans-serif; color: #F4F2F7;
  background: var(--dc-ink); border: 1px solid color-mix(in srgb, var(--dc-second) 55%, transparent); border-radius: 12px; padding: 5px 6px 5px 4px;
  box-shadow: 0 8px 28px rgba(0,0,0,.4);
}
.dc-icon.ask .tag { display: flex; animation: pill-in 450ms cubic-bezier(.2,.8,.2,1) both; }
.dc-icon .tag button { all: unset; cursor: pointer; border-radius: 8px; padding: 8px; }
.dc-icon .tag button:focus-visible { outline: 2px solid var(--dc-second); }
.dc-icon .tag .dismiss { color: #9B98A6; font-size: 16px; }
/* locked (nothing tried yet): quiet icon */
.dc-icon.quiet > button { opacity: .75; }
.dc-icon.quiet > button::after, .dc-icon.quiet .dot { display: none; }
.dc-icon.wake > button { animation: icon-wake 1.2s cubic-bezier(.2,.8,.2,1) both; box-shadow: 0 0 0 6px color-mix(in srgb, var(--dc-second) 35%, transparent), 0 6px 24px rgba(0,0,0,.4); }
@keyframes icon-wake { 0% { transform: scale(1); } 20% { transform: scale(1.35); } 40% { transform: scale(.92); } 60% { transform: scale(1.15); } 100% { transform: none; } }
@keyframes icon-pop { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: none; } }
@keyframes icon-ring { 0% { opacity: .9; transform: scale(.9); } 100% { opacity: 0; transform: scale(1.5); } }
@media (prefers-reduced-motion: reduce) {
  .dc-icon > button { animation: fade 150ms linear both; }
  .dc-icon > button::after { animation: none; opacity: 0; }
  .dc-icon.ask .tag { animation: fade 150ms linear both; }
}
@media (prefers-reduced-motion: reduce) {
  .frame { transition: none; }
  .grow, .pill-in { animation: fade 150ms linear both; }
  .shrink { animation: none; }
  .grow .corner { animation: none; }
}
`;

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let icon: HTMLDivElement | null = null;
let iconBtn: HTMLButtonElement | null = null;
let iconShift = 0; // 48 when Dojo has a control under the icon
let editorWatch: { el: Element; ro: ResizeObserver } | null = null;
let frame: HTMLDivElement | null = null;
let iframe: HTMLIFrameElement | null = null;
let view: LayoutView = 'closed';
let raf = 0;
let listening = false;
let syncTimer: number | undefined;
let scanning = false;
const scanned = new Set<string>(); // challenge ids whose sweep already played
let scanInfo: (() => ScanInfo) | null = null;
// The skin follows the site (and, in demo mode, the panel's skin switcher: `dc:skinOverride`).
let pageSite: Site = 'dojo';
let override: SkinOverride = null;
let skin: Skin = skinFor(pageSite);
let storageListener: ((c: Record<string, chrome.storage.StorageChange>, area: string) => void) | null = null;
// From the "try it first" tracker: locked until own code was run; `failedRun` names a failing run.
let coach = { locked: true, failedRun: '' };
let seenRun = ''; // failed run the student has already opened or dismissed

// False in a copy of this script left behind by an extension reload; any other
// chrome.* call then throws "Extension context invalidated".
const alive = () => !!chrome.runtime?.id;
const extensionOrigin = () => new URL(chrome.runtime.getURL('')).origin;
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Our own mark, recoloured by the skin (never a site's logo): the bubble takes the accent, the spark the second colour.
function makeMark(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 128 128');
  svg.setAttribute('width', '26');
  svg.setAttribute('height', '26');
  svg.setAttribute('aria-hidden', 'true');
  const bubble = document.createElementNS(ns, 'path');
  bubble.setAttribute('fill', 'var(--dc-accent)');
  bubble.setAttribute('fill-rule', 'evenodd');
  bubble.setAttribute('d', 'M36 12 H62 A50 50 0 0 1 62 112 H40 L14 124 L22 104 V26 Q22 12 36 12 Z M46 36 V88 H62 A26 26 0 0 0 62 36 Z');
  const spark = document.createElementNS(ns, 'path');
  spark.setAttribute('fill', 'var(--dc-second)');
  spark.setAttribute('d', 'M62 46 L66 58 L78 62 L66 66 L62 78 L58 66 L46 62 L58 58 Z');
  svg.append(bubble, spark);
  return svg;
}

// Re-skins everything we draw: the colours, the icon's label and the panel frame's title. Live.
function applySkin(): void {
  skin = skinFor(pageSite, override);
  if (host) for (const [name, value] of Object.entries(overlayVars(skin))) host.style.setProperty?.(name, value);
  iconBtn?.setAttribute('aria-label', `Open ${skin.name}`);
  if (iframe) iframe.title = skin.name;
}

function setOverride(value: unknown): void {
  override = isSkinOverride(value) ? value : null;
  applySkin();
}

export function setCoachState(next: { locked: boolean; failedRun: string }): void {
  if (next.locked === coach.locked && next.failedRun === coach.failedRun) return;
  // Unlocking (own code run for the first time): a short bounce so the icon gets noticed.
  if (coach.locked && !next.locked && icon && !reducedMotion()) {
    icon.classList.remove('wake');
    void icon.offsetWidth; // restart the animation
    icon.classList.add('wake');
    window.setTimeout(() => icon?.classList.remove('wake'), 1300);
  }
  coach = next;
  scheduleReposition();
}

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

// Height the app reported for its content (full view). 0 = unknown: use the full height.
let contentHeight = 0;
let wide = false; // the student expanded the panel
const MIN_PANEL_HEIGHT = 160;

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
  if (view !== 'closed') seenRun = coach.failedRun; // the open panel already covers this run
  const vp = { width: window.innerWidth, height: window.innerHeight };
  const editor = editorBox();
  positionIcon(editor);
  if (!frame || view === 'closed') return;
  if (view === 'pill') return applyBox(pillBox(editor, vp));
  const box = fullBox(editor, vp, wide);
  if (contentHeight > 0 && !wide) box.height = Math.min(box.height, Math.max(MIN_PANEL_HEIGHT, contentHeight));
  applyBox(box);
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
  shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = CSS;
  shadow.append(style);

  icon = document.createElement('div');
  icon.className = 'dc-icon';
  iconBtn = document.createElement('button');
  iconBtn.type = 'button';
  const dot = document.createElement('span');
  dot.className = 'dot';
  iconBtn.append(makeMark(), dot);
  const tag = document.createElement('div');
  tag.className = 'tag';
  const ask = document.createElement('button');
  ask.type = 'button';
  ask.textContent = 'Stuck? I can help.';
  ask.addEventListener('click', () => openFromIcon());
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'dismiss';
  dismiss.setAttribute('aria-label', 'Dismiss');
  dismiss.textContent = '×';
  dismiss.addEventListener('click', () => {
    seenRun = coach.failedRun;
    scheduleReposition();
  });
  tag.append(ask, dismiss);
  icon.append(tag, iconBtn);
  iconBtn.addEventListener('click', () => openFromIcon());
  shadow.append(icon);
  document.documentElement.append(host);
  applySkin();

  if (!listening) {
    listening = true;
    window.addEventListener('message', onMessage);
    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, true);
  }
}

// The panel frame (and its iframe) is only built on the first open.
function ensureFrame(): void {
  ensureHost();
  if (frame || !shadow) return;
  frame = document.createElement('div');
  frame.className = 'frame';
  const backing = document.createElement('div');
  backing.className = 'backing';
  iframe = document.createElement('iframe');
  iframe.title = skin.name;
  iframe.src = chrome.runtime.getURL(`sidepanel.html?mode=overlay&site=${pageSite}`);
  // "Copy prompt for another AI" needs the clipboard; an iframe gets it only when allowed.
  iframe.allow = 'clipboard-write';
  const corners = ['tl', 'tr', 'bl', 'br'].map((c) => {
    const el = document.createElement('i');
    el.className = `corner ${c}`;
    return el;
  });
  frame.append(backing, iframe, ...corners);
  shadow.append(frame);
}

// Opening the panel: the first time per challenge, the sweep plays first; later opens skip it.
async function openPanel(): Promise<void> {
  if (scanning) return;
  seenRun = coach.failedRun;
  const info = scanInfo?.();
  const regions = info ? Object.values(info.regions).some((r) => !!r) : false;
  if (!coach.locked && info && shadow && regions && info.key && !scanned.has(info.key) && !scanReduced()) {
    scanned.add(info.key);
    scanning = true;
    const at = icon?.getBoundingClientRect(); // where the pulse variant grows from
    const origin = at && at.width > 0 ? { x: at.left + at.width / 2, y: at.top + at.height / 2 } : undefined;
    icon?.classList.remove('show');
    try {
      await runScan(shadow, info, skin, origin);
    } finally {
      scanning = false;
    }
    if (!host) return; // torn down meanwhile
  }
  setView('full');
}

function openFromIcon(): void {
  void openPanel();
}

// Keeps the icon glued to the editor's top-right corner and out of Dojo's own controls.
function positionIcon(editor: Box | null): void {
  if (!icon) return;
  const show = !!editor && view === 'closed' && !scanning;
  icon.classList.toggle('show', show);
  icon.classList.toggle('quiet', coach.locked);
  icon.classList.toggle('ask', !!coach.failedRun && coach.failedRun !== seenRun);
  if (!show || !editor) return;
  const left = editor.left + editor.width - 56;
  const baseTop = editor.top + 12;
  // Something clickable of Dojo's under the icon's centre? Then step 48 px down.
  const hit = document.elementFromPoint(left + 22, baseTop + 22);
  if (hit && hit !== host) {
    const control = hit.closest('button, a, [role="button"], input, select');
    iconShift = control && !hit.closest(EDITOR_SELECTOR) ? 48 : 0;
  }
  icon.style.left = `${left}px`;
  icon.style.top = `${baseTop + iconShift}px`;
}

function watchEditor(editor: Element | null): void {
  if (editorWatch?.el === editor) return;
  editorWatch?.ro.disconnect();
  editorWatch = null;
  if (!editor) return;
  const ro = new ResizeObserver(scheduleReposition);
  ro.observe(editor);
  editorWatch = { el: editor, ro };
}

// A left-behind copy removes only what it created, then goes quiet.
function retire(): void {
  window.clearInterval(syncTimer);
  if (storageListener) chrome.storage?.onChanged?.removeListener(storageListener);
  storageListener = null;
  destroyOverlay();
}

function onMessage(event: MessageEvent): void {
  if (!alive()) return retire(); // every postMessage on the page lands here
  const msg = parseLayoutMessage(event, extensionOrigin(), iframe?.contentWindow);
  if (!msg) return;
  if (msg.height !== undefined) contentHeight = msg.height;
  if (msg.wide !== undefined) wide = msg.wide;
  setView(msg.view);
  scheduleReposition();
}

export function getView(): LayoutView {
  return view;
}

export function setView(next: LayoutView): void {
  if (next === view || !isPracticeUrl(location.href)) return;
  ensureFrame();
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
    reposition();
    const active = document.activeElement;
    if (!active || active === document.body) iconBtn?.focus(); // keyboard users land back on the icon
    return;
  }

  frame.classList.toggle('pill', next === 'pill');
  icon?.classList.remove('show');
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
  if (!isPracticeUrl(location.href)) return;
  if (view === 'closed') void openPanel();
  else setView('closed');
}

export function destroyOverlay(): void {
  window.cancelAnimationFrame(raf);
  raf = 0;
  host?.remove(); // own copy only: a newer script's overlay uses the same id
  editorWatch?.ro.disconnect();
  editorWatch = null;
  scanning = false;
  coach = { locked: true, failedRun: '' };
  seenRun = '';
  host = shadow = icon = iconBtn = frame = iframe = null;
  iconShift = 0;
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
  if (!alive()) return retire();
  if (!isPracticeUrl(location.href)) {
    destroyOverlay();
    return;
  }
  const editor = document.querySelector(EDITOR_SELECTOR);
  if (editor && !host) ensureHost();
  if (host) {
    watchEditor(editor);
    scheduleReposition();
  }
}

export function initOverlay(getScanInfo: () => ScanInfo): void {
  scanInfo = getScanInfo;
  pageSite = siteForHost(location.hostname) ?? 'dojo';
  override = null;
  skin = skinFor(pageSite);
  document.getElementById(ROOT_ID)?.remove(); // a stale copy left by a reloaded extension
  // The demo skin switcher (`dc:skinOverride`) re-skins the icon and the next scan live.
  if (chrome.storage?.local && !storageListener) {
    void chrome.storage.local.get(SKIN_OVERRIDE_KEY).then((s) => setOverride(s[SKIN_OVERRIDE_KEY]), () => {});
    storageListener = (changes, area) => {
      if (area === 'local' && alive() && changes[SKIN_OVERRIDE_KEY]) setOverride(changes[SKIN_OVERRIDE_KEY].newValue);
    };
    chrome.storage.onChanged.addListener(storageListener);
  }
  syncTimer = window.setInterval(syncOverlay, 500);
  syncOverlay();
}
