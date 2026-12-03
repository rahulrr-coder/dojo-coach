// Small DOM helpers shared by the site adapters. Read-only.

export const EDITOR_SELECTOR = '.monaco-editor';

export function insideEditor(node: Node | null, selector = EDITOR_SELECTOR): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  return !!el?.closest(selector);
}

export function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

export function innerText(el: Element): string {
  return (el as HTMLElement).innerText ?? '';
}

// First visible text node outside the editor that satisfies `test`.
export function findText(test: (text: string) => boolean): Text | null {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !test(node.nodeValue ?? '')) continue;
    if (insideEditor(parent) || !isVisible(parent)) continue;
    return node as Text;
  }
  return null;
}

// Runs a read and returns `fallback` if anything in it throws (a changed page must never break the panel).
export function soft<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}
