import { afterEach, describe, expect, it, vi } from 'vitest';
import { initOverlay, ROOT_ID } from './overlay';

// Just enough of a page for the overlay host: an editor, elements and window listeners.
function fakePage() {
  const listeners: Record<string, (e: unknown) => void> = {};
  let root: FakeEl | null = null; // whatever currently sits at #dojo-coach-root
  class FakeEl {
    id = '';
    style: Record<string, unknown> = { setProperty() {} };
    classList = { add() {}, remove() {}, toggle() {} };
    append(...children: FakeEl[]) {
      for (const c of children) if (c.id === ROOT_ID) root = c;
    }
    remove() {
      if (root === this) root = null;
    }
    attachShadow() {
      return new FakeEl();
    }
    setAttribute() {}
    addEventListener() {}
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 0, height: 0 };
    }
  }
  const documentElement = new FakeEl();
  vi.stubGlobal('document', {
    documentElement,
    createElement: () => new FakeEl(),
    createElementNS: () => new FakeEl(),
    getElementById: () => root,
    querySelector: () => new FakeEl(),
    querySelectorAll: () => [],
  });
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    removeEventListener: (type: string) => delete listeners[type],
    setInterval: (fn: () => void) => setInterval(fn, 500),
    clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    innerWidth: 1300,
    innerHeight: 900,
  });
  vi.stubGlobal('location', {
    pathname: '/dojo/workout/python',
    hostname: 'kalvium.community',
    href: 'https://kalvium.community/dojo/workout/python',
  });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  return {
    listeners,
    root: () => root,
    newerCopyTakesOver() {
      const newer = new FakeEl();
      newer.id = ROOT_ID;
      documentElement.append(newer);
      return newer;
    },
  };
}

describe('overlay left behind by an extension reload', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['a page message', 'its own timer'])('retires quietly on %s', (trigger) => {
    vi.useFakeTimers();
    const page = fakePage();
    const runtime: { id?: string; getURL: (p: string) => string } = {
      id: 'abc',
      getURL: (p) => {
        if (!runtime.id) throw new Error('Extension context invalidated.');
        return `chrome-extension://abc/${p}`;
      },
    };
    vi.stubGlobal('chrome', { runtime });
    initOverlay(() => ({ key: '', regions: { problem: null, code: null, tests: null }, facts: [] }));
    expect(page.root()).not.toBeNull();

    delete runtime.id; // the extension was reloaded
    const newer = page.newerCopyTakesOver();

    if (trigger === 'a page message') {
      expect(() => page.listeners.message({ data: {}, origin: 'https://kalvium.community' })).not.toThrow();
    } else {
      vi.advanceTimersByTime(2000);
    }
    expect(page.root()).toBe(newer); // the new copy's overlay survives
    expect(page.listeners.message).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});
