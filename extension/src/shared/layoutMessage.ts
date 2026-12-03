// Validates the one message the overlay iframe may send to the Dojo page.
import { PANEL_SOURCE, type LayoutMessage } from './messages';

const VIEWS = ['full', 'pill', 'closed'];

// Accepts only: from the extension's own origin, from our iframe, with exactly the LAYOUT shape.
export function parseLayoutMessage(
  event: { origin: string; source: unknown; data: unknown },
  extensionOrigin: string,
  iframeWindow: unknown,
): LayoutMessage | null {
  if (event.origin !== extensionOrigin) return null;
  if (!iframeWindow || event.source !== iframeWindow) return null;
  const d = event.data as Partial<LayoutMessage> | null;
  if (!d || typeof d !== 'object') return null;
  if (d.source !== PANEL_SOURCE || d.type !== 'LAYOUT' || typeof d.view !== 'string' || !VIEWS.includes(d.view)) return null;
  if (d.height !== undefined && (typeof d.height !== 'number' || !Number.isFinite(d.height) || d.height < 40 || d.height > 4000)) return null;
  const msg: LayoutMessage = { source: PANEL_SOURCE, type: 'LAYOUT', view: d.view as LayoutMessage['view'] };
  if (d.wide !== undefined && typeof d.wide !== 'boolean') return null;
  if (d.height !== undefined) msg.height = Math.round(d.height);
  if (d.wide !== undefined) msg.wide = d.wide;
  return msg;
}
