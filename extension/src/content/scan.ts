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
.scan { position: fixed; inset: 0; z-index: 2147482999; pointer-events: none; overflow: hidden;
  background: rgba(14,13,19,.20); animation: dim 1.4s ease both; }
.grid {
  position: absolute; inset: 0; opacity: 0; animation: grid 1.4s ease both;
  background-image: linear-gradient(rgba(240,184,71,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(240,184,71,.16) 1px, transparent 1px);
  background-size: 32px 32px;
}
.band {
  position: absolute; top: 0; bottom: 0; left: 0; width: 260px;
  background: linear-gradient(90deg, rgba(239,56,55,0), rgba(239,56,55,.18) 60%, rgba(240,184,71,.42) 97%, #F0B847);
  box-shadow: 10px 0 36px rgba(240,184,71,.45);
  animation: sweep 1.15s cubic-bezier(.45,0,.2,1) both;
}
.box { position: absolute; opacity: 0; animation: show 1ms linear both; animation-delay: var(--d); }
.box i { position: absolute; width: 22px; height: 22px; border: 0 solid #F0B847;
  filter: drop-shadow(0 0 6px rgba(240,184,71,.7)); animation: snap 420ms cubic-bezier(.2,.9,.25,1.15) both; animation-delay: var(--d); }
.box i:nth-child(1) { top: -4px; left: -4px; border-top-width: 2px; border-left-width: 2px; border-top-left-radius: 8px; --x: -14px; --y: -14px; }
.box i:nth-child(2) { top: -4px; right: -4px; border-top-width: 2px; border-right-width: 2px; border-top-right-radius: 8px; --x: 14px; --y: -14px; }
.box i:nth-child(3) { bottom: -4px; left: -4px; border-bottom-width: 2px; border-left-width: 2px; border-bottom-left-radius: 8px; --x: -14px; --y: 14px; }
.box i:nth-child(4) { bottom: -4px; right: -4px; border-bottom-width: 2px; border-right-width: 2px; border-bottom-right-radius: 8px; --x: 14px; --y: 14px; }
.box b { position: absolute; top: 10px; left: 12px; padding: 4px 8px; border-radius: 6px; background: #F0B847; color: #0E0D13;
  font: 600 11px/1 'JetBrains Mono', ui-monospace, Menlo, monospace; letter-spacing: .06em;
  animation: rise 260ms ease-out both; animation-delay: calc(var(--d) + 120ms); }
.box.alert b { background: #EF3837; color: #fff; }
.log {
  position: absolute; right: 24px; bottom: 24px; min-width: 300px; padding: 12px 16px; border-radius: 14px;
  background: rgba(14,13,19,.9); border: 1px solid rgba(255,255,255,.1); box-shadow: 0 20px 50px rgba(14,13,19,.4);
  font: 500 12px/1.9 'JetBrains Mono', ui-monospace, Menlo, monospace; color: #C9C5D3;
  animation: rise 220ms ease-out both;
}
.log .head { color: #F0B847; }
.log div { opacity: 0; animation: rise 160ms ease-out both; animation-delay: calc(200ms + var(--i) * 170ms); }
.log .ok { color: #3DD68C; }
@keyframes dim { 0% { opacity: 0; } 15%, 85% { opacity: 1; } 100% { opacity: 0; } }
@keyframes grid { 0% { opacity: 0; } 25% { opacity: 1; } 100% { opacity: 0; } }
@keyframes sweep { from { transform: translateX(-260px); } to { transform: translateX(100vw); } }
@keyframes show { to { opacity: 1; } }
@keyframes snap { from { opacity: 0; transform: translate(var(--x), var(--y)) scale(1.6); } to { opacity: 1; transform: none; } }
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
    box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;--d:${200 + n * 170}ms`;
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
  head.textContent = '$ coach scan';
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
