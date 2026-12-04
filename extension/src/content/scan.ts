// The scan: a faint grid, a moving band, corner brackets that lock onto the problem, the editor and
// the test result, and a small terminal box listing what was read. Drawn inside the overlay's shadow
// root, 1.7 s. One variant per skin: `sweep` (Dojo, today's), `drop` (LeetCode: the band falls top to
// bottom) and `pulse` (HackerRank: rings grow out of the coach icon). See docs/REDESIGN.md V7.

import type { ScanVariant, Skin } from '../shared/skins';

export interface ScanRegions {
  problem: Element | null;
  code: Element | null;
  tests: Element | null;
}

export interface ScanInfo {
  key: string; // challenge id; the sweep plays once per key
  regions: ScanRegions;
  facts: string[]; // real values from the current snapshot, ending with "✓ ready"
}

export const SCAN_MS = 1700;

const CSS = `
.scan { position: fixed; inset: 0; z-index: 2147482999; pointer-events: none; overflow: hidden;
  background: color-mix(in srgb, var(--dc-ink) 48%, transparent); animation: dim 1.7s ease both; }
.grid {
  position: absolute; inset: 0; opacity: 0; animation: grid 1.7s ease both;
  background-image: linear-gradient(color-mix(in srgb, var(--dc-second) 26%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--dc-second) 26%, transparent) 1px, transparent 1px);
  background-size: 32px 32px;
}
.scan.v-drop .band, .scan.v-pulse .band { display: none; }
.drop-band { position: absolute; left: 0; right: 0; top: 0; height: 300px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--dc-accent) 0%, transparent), color-mix(in srgb, var(--dc-accent) 30%, transparent) 55%, color-mix(in srgb, var(--dc-second) 65%, transparent) 96%, color-mix(in srgb, var(--dc-second) 65%, #fff));
  box-shadow: 0 14px 60px 8px color-mix(in srgb, var(--dc-second) 65%, transparent);
  animation: drop 1.15s cubic-bezier(.45,0,.2,1) both; }
.ring { position: absolute; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%; opacity: 0;
  border: 3px solid var(--dc-second); box-shadow: 0 0 24px color-mix(in srgb, var(--dc-second) 60%, transparent), inset 0 0 24px color-mix(in srgb, var(--dc-accent) 35%, transparent);
  animation: ring 1.25s cubic-bezier(.2,.6,.3,1) both; animation-delay: var(--d); }
.band {
  position: absolute; top: 0; bottom: 0; left: 0; width: 420px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--dc-accent) 0%, transparent), color-mix(in srgb, var(--dc-accent) 30%, transparent) 55%, color-mix(in srgb, var(--dc-second) 65%, transparent) 96%, color-mix(in srgb, var(--dc-second) 65%, #fff));
  box-shadow: 14px 0 60px 8px color-mix(in srgb, var(--dc-second) 65%, transparent);
  animation: sweep 1.15s cubic-bezier(.45,0,.2,1) both;
}
.box { position: absolute; opacity: 0; border-radius: 10px; animation: box 1ms linear both; animation-delay: var(--d);
  background: color-mix(in srgb, var(--dc-second) 7%, transparent); outline: 1px solid color-mix(in srgb, var(--dc-second) 45%, transparent); }
.box.alert { background: color-mix(in srgb, var(--dc-accent) 8%, transparent); outline-color: color-mix(in srgb, var(--dc-accent) 55%, transparent); }
.box i { position: absolute; width: 32px; height: 32px; border: 0 solid var(--dc-second);
  filter: drop-shadow(0 0 10px color-mix(in srgb, var(--dc-second) 90%, transparent)); animation: snap 480ms cubic-bezier(.2,.9,.25,1.15) both; animation-delay: var(--d); }
.box.alert i { border-color: color-mix(in srgb, var(--dc-accent) 85%, #fff); filter: drop-shadow(0 0 10px color-mix(in srgb, var(--dc-accent) 90%, transparent)); }
.box i:nth-child(1) { top: -5px; left: -5px; border-top-width: 3px; border-left-width: 3px; border-top-left-radius: 10px; --x: -20px; --y: -20px; }
.box i:nth-child(2) { top: -5px; right: -5px; border-top-width: 3px; border-right-width: 3px; border-top-right-radius: 10px; --x: 20px; --y: -20px; }
.box i:nth-child(3) { bottom: -5px; left: -5px; border-bottom-width: 3px; border-left-width: 3px; border-bottom-left-radius: 10px; --x: -20px; --y: 20px; }
.box i:nth-child(4) { bottom: -5px; right: -5px; border-bottom-width: 3px; border-right-width: 3px; border-bottom-right-radius: 10px; --x: 20px; --y: 20px; }
.box b { position: absolute; top: 12px; left: 14px; padding: 6px 11px; border-radius: 8px; background: var(--dc-second); color: var(--dc-ink);
  font: 700 13px/1 'JetBrains Mono', ui-monospace, Menlo, monospace; letter-spacing: .08em;
  box-shadow: 0 6px 20px rgba(0,0,0,.35);
  animation: rise 300ms ease-out both; animation-delay: calc(var(--d) + 140ms); }
.box.alert b { background: var(--dc-accent); color: #fff; }
.log {
  position: absolute; right: 28px; bottom: 28px; min-width: 360px; padding: 16px 20px; border-radius: 16px;
  background: color-mix(in srgb, var(--dc-ink) 96%, transparent); border: 1px solid color-mix(in srgb, var(--dc-second) 35%, transparent); box-shadow: 0 24px 60px color-mix(in srgb, var(--dc-ink) 55%, transparent);
  font: 500 14px/1.9 'JetBrains Mono', ui-monospace, Menlo, monospace; color: #DAD6E3;
  animation: rise 240ms ease-out both;
}
.log .head { color: var(--dc-second); font-weight: 700; }
.log div { opacity: 0; animation: rise 180ms ease-out both; animation-delay: calc(180ms + var(--i) * 190ms); }
.log .ok { color: #3DD68C; font-weight: 700; }
@keyframes dim { 0% { opacity: 0; } 10%, 88% { opacity: 1; } 100% { opacity: 0; } }
@keyframes grid { 0% { opacity: 0; } 20% { opacity: 1; } 85% { opacity: .6; } 100% { opacity: 0; } }
@keyframes drop { from { transform: translateY(-300px); } to { transform: translateY(100vh); } }
@keyframes ring { 0% { opacity: .95; transform: scale(.2); } 100% { opacity: 0; transform: scale(26); } }
@keyframes sweep { from { transform: translateX(-420px); } to { transform: translateX(100vw); } }
@keyframes box { to { opacity: 1; } }
@keyframes snap { from { opacity: 0; transform: translate(var(--x), var(--y)) scale(1.8); } to { opacity: 1; transform: none; } }
@keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
`;

const LABELS: Array<[keyof ScanRegions, string]> = [
  ['problem', 'PROBLEM'],
  ['code', 'YOUR CODE'],
  ['tests', 'TESTS'],
];

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The variant's own moving part: the falling band, or the rings that grow out of the icon (default: centre).
function addVariant(layer: HTMLElement, variant: ScanVariant, origin?: { x: number; y: number }): void {
  if (variant === 'drop') {
    const band = document.createElement('div');
    band.className = 'drop-band';
    layer.append(band);
  } else if (variant === 'pulse') {
    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    for (let i = 0; i < 3; i++) {
      const ring = document.createElement('div');
      ring.className = 'ring';
      ring.style.cssText = `left:${x}px;top:${y}px;--d:${i * 260}ms`;
      layer.append(ring);
    }
  }
}

// Draws the scan and resolves when it is done (1.7 s). Skipped under reduced motion.
export function runScan(
  root: ShadowRoot,
  info: ScanInfo,
  skin: Pick<Skin, 'scan' | 'logPrompt' | 'scanColor'> = { scan: 'sweep', logPrompt: 'coach', scanColor: '#EF3837' },
  origin?: { x: number; y: number }, // the coach icon's centre, for the pulse variant
): Promise<void> {
  if (reducedMotion()) return Promise.resolve();
  const layer = document.createElement('div');
  layer.className = `scan v-${skin.scan}`;
  // The whole sweep (grid, band, brackets, labels) takes the site's scan colour.
  layer.style.setProperty('--dc-second', skin.scanColor);
  const style = document.createElement('style');
  style.textContent = CSS;
  layer.append(style);
  const grid = document.createElement('div');
  grid.className = 'grid';
  const band = document.createElement('div');
  band.className = 'band';
  layer.append(grid, band);
  addVariant(layer, skin.scan, origin);

  let n = 0;
  for (const [key, label] of LABELS) {
    const el = info.regions[key];
    if (!el?.isConnected) continue; // regions not found are skipped silently
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 24) continue;
    const box = document.createElement('div');
    box.className = 'box';
    box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--d:${220 + n * 220}ms`;
    if (key === 'tests') box.classList.add('alert');
    const tag = document.createElement('b');
    tag.textContent = label;
    box.append(document.createElement('i'), document.createElement('i'), document.createElement('i'), document.createElement('i'), tag);
    layer.append(box);
    n++;
  }

  const log = document.createElement('div');
  log.className = 'log';
  const head = document.createElement('div');
  head.className = 'head';
  head.style.setProperty('--i', '0');
  head.textContent = `$ ${skin.logPrompt} scan`;
  log.append(head);
  info.facts.slice(0, 4).forEach((fact, i) => {
    const line = document.createElement('div');
    line.style.setProperty('--i', String(i + 1));
    if (fact.startsWith('✓')) line.className = 'ok';
    line.textContent = fact;
    log.append(line);
  });
  layer.append(log);
  root.append(layer);

  return new Promise((resolve) => {
    window.setTimeout(() => {
      layer.remove();
      resolve();
    }, SCAN_MS);
  });
}
