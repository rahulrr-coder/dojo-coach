import { PANEL_SOURCE, type LayoutMessage, type LayoutView } from './messages';

// True when this app runs inside the in-page overlay iframe (?mode=overlay).
export const isOverlay = () => document.documentElement.dataset.mode === 'overlay';

// Tells the content script how big the overlay frame should be. No-op in the side panel.
export function sendLayout(view: LayoutView, height?: number, wide?: boolean): void {
  if (!isOverlay()) return;
  const msg: LayoutMessage = { source: PANEL_SOURCE, type: 'LAYOUT', view };
  if (height !== undefined) msg.height = height;
  if (wide !== undefined) msg.wide = wide;
  window.parent.postMessage(msg, '*');
}
