// The sweep: a faint gold grid, a red→gold band, corner brackets that lock onto the problem,
// the editor and the test result, and a small terminal box listing what was read.
// Drawn inside the overlay's shadow root. Total 1.7 s. See docs/REDESIGN.md V7.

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
  background: rgba(14,13,19,.48); animation: dim 1.7s ease both; }
.grid {
  position: absolute; inset: 0; opacity: 0; animation: grid 1.7s ease both;
  background-image: linear-gradient(rgba(240,184,71,.26) 1px, transparent 1px), linear-gradient(90deg, rgba(240,184,71,.26) 1px, transparent 1px);
  background-size: 32px 32px;
}
.band {
  position: absolute; top: 0; bottom: 0; left: 0; width: 420px;
  background: linear-gradient(90deg, rgba(239,56,55,0), rgba(239,56,55,.30) 55%, rgba(240,184,71,.65) 96%, #FFD77A);
  box-shadow: 14px 0 60px 8px rgba(240,184,71,.65);
  animation: sweep 1.15s cubic-bezier(.45,0,.2,1) both;
}
.box { position: absolute; opacity: 0; border-radius: 10px; animation: box 1ms linear both; animation-delay: var(--d);
  background: rgba(240,184,71,.07); outline: 1px solid rgba(240,184,71,.45); }
.box.alert { background: rgba(239,56,55,.08); outline-color: rgba(239,56,55,.55); }
.box i { position: absolute; width: 32px; height: 32px; border: 0 solid #F0B847;
  filter: drop-shadow(0 0 10px rgba(240,184,71,.9)); animation: snap 480ms cubic-bezier(.2,.9,.25,1.15) both; animation-delay: var(--d); }
.box.alert i { border-color: #FF5A59; filter: drop-shadow(0 0 10px rgba(239,56,55,.9)); }
.box i:nth-child(1) { top: -5px; left: -5px; border-top-width: 3px; border-left-width: 3px; border-top-left-radius: 10px; --x: -20px; --y: -20px; }
.box i:nth-child(2) { top: -5px; right: -5px; border-top-width: 3px; border-right-width: 3px; border-top-right-radius: 10px; --x: 20px; --y: -20px; }
.box i:nth-child(3) { bottom: -5px; left: -5px; border-bottom-width: 3px; border-left-width: 3px; border-bottom-left-radius: 10px; --x: -20px; --y: 20px; }
.box i:nth-child(4) { bottom: -5px; right: -5px; border-bottom-width: 3px; border-right-width: 3px; border-bottom-right-radius: 10px; --x: 20px; --y: 20px; }
.box b { position: absolute; top: 12px; left: 14px; padding: 6px 11px; border-radius: 8px; background: #F0B847; color: #0E0D13;
  font: 700 13px/1 'JetBrains Mono', ui-monospace, Menlo, monospace; letter-spacing: .08em;
  box-shadow: 0 6px 20px rgba(0,0,0,.35);
  animation: rise 300ms ease-out both; animation-delay: calc(var(--d) + 140ms); }
.box.alert b { background: #EF3837; color: #fff; }
.log {
  position: absolute; right: 28px; bottom: 28px; min-width: 360px; padding: 16px 20px; border-radius: 16px;
  background: rgba(14,13,19,.96); border: 1px solid rgba(240,184,71,.35); box-shadow: 0 24px 60px rgba(14,13,19,.55);
  font: 500 14px/1.9 'JetBrains Mono', ui-monospace, Menlo, monospace; color: #DAD6E3;
  animation: rise 240ms ease-out both;
}
.log .head { color: #F0B847; font-weight: 700; }
.log div { opacity: 0; animation: rise 180ms ease-out both; animation-delay: calc(180ms + var(--i) * 190ms); }
.log .ok { color: #3DD68C; font-weight: 700; }
@keyframes dim { 0% { opacity: 0; } 10%, 88% { opacity: 1; } 100% { opacity: 0; } }
@keyframes grid { 0% { opacity: 0; } 20% { opacity: 1; } 85% { opacity: .6; } 100% { opacity: 0; } }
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

// Draws the sweep and resolves when it is done (1.7 s). Skipped under reduced motion.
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
