// The sweep: a faint gold grid, a red→gold band, corner brackets that lock onto the problem,
// the editor and the test result, and a small terminal box listing what was read.
// Drawn inside the overlay's shadow root. Total ≤ 1.5 s. See docs/REDESIGN.md V7.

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

export const SCAN_MS = 1400;

const CSS = `
.scan { position: fixed; inset: 0; z-index: 2147482999; pointer-events: none; overflow: hidden; }
.grid {
  position: absolute; inset: 0; opacity: 0; animation: grid 1.5s ease both;
  background-image: linear-gradient(rgba(240,184,71,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(240,184,71,.10) 1px, transparent 1px);
  background-size: 32px 32px;
}
.band {
  position: absolute; top: 0; bottom: 0; left: 0; width: 160px; opacity: .9;
  background: linear-gradient(90deg, transparent, rgba(239,56,55,.35), rgba(240,184,71,.55));
  border-right: 2px solid #F0B847; animation: sweep 1.2s cubic-bezier(.45,0,.2,1) both;
}
.box { position: absolute; opacity: 0; animation: lock 500ms cubic-bezier(.2,.8,.2,1) both; animation-delay: var(--d); }
.box i { position: absolute; width: 14px; height: 14px; border: 0 solid #F0B847; }
.box i:nth-child(1) { top: -2px; left: -2px; border-top-width: 2px; border-left-width: 2px; }
.box i:nth-child(2) { top: -2px; right: -2px; border-top-width: 2px; border-right-width: 2px; }
.box i:nth-child(3) { bottom: -2px; left: -2px; border-bottom-width: 2px; border-left-width: 2px; }
.box i:nth-child(4) { bottom: -2px; right: -2px; border-bottom-width: 2px; border-right-width: 2px; }
.box b { position: absolute; top: -20px; left: 0; font: 500 10px/1 'JetBrains Mono', ui-monospace, Menlo, monospace; letter-spacing: .1em; color: #F0B847; }
.log {
  position: absolute; right: 24px; bottom: 24px; min-width: 240px; padding: 10px 12px; border-radius: 12px;
  background: rgba(14,13,19,.55); border: 1px solid rgba(255,255,255,.12); backdrop-filter: blur(6px);
  font: 400 12px/1.7 'JetBrains Mono', ui-monospace, Menlo, monospace; color: #F4F2F7;
}
.log div { opacity: 0; animation: rise 120ms ease-out both; animation-delay: calc(300ms + var(--i) * 120ms); }
.log .ok { color: #3DD68C; }
@keyframes grid { 0% { opacity: 0; } 30% { opacity: 1; } 100% { opacity: 0; } }
@keyframes sweep { from { transform: translateX(-200px); } to { transform: translateX(100vw); } }
@keyframes lock { from { opacity: 0; transform: scale(2.2); } to { opacity: 1; transform: none; } }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
`;

const LABELS: Array<[keyof ScanRegions, string]> = [
  ['problem', 'PROBLEM'],
  ['code', 'YOUR CODE'],
  ['tests', 'TESTS'],
];

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Draws the sweep and resolves when it is done (≤ 1.5 s). Skipped under reduced motion.
export function runScan(root: ShadowRoot, info: ScanInfo): Promise<void> {
  if (reducedMotion()) return Promise.resolve();
  const layer = document.createElement('div');
  layer.className = 'scan';
  const style = document.createElement('style');
  style.textContent = CSS;
  layer.append(style);
  const grid = document.createElement('div');
  grid.className = 'grid';
  const band = document.createElement('div');
  band.className = 'band';
  layer.append(grid, band);

  let n = 0;
  for (const [key, label] of LABELS) {
    const el = info.regions[key];
    if (!el?.isConnected) continue; // regions not found are skipped silently
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 24) continue;
    const box = document.createElement('div');
    box.className = 'box';
    box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--d:${200 + n * 150}ms`;
    const tag = document.createElement('b');
    tag.textContent = label;
    box.append(document.createElement('i'), document.createElement('i'), document.createElement('i'), document.createElement('i'), tag);
    layer.append(box);
    n++;
  }

  const log = document.createElement('div');
  log.className = 'log';
  info.facts.slice(0, 4).forEach((fact, i) => {
    const line = document.createElement('div');
    line.style.setProperty('--i', String(i));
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
