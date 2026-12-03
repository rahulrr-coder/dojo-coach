import { describe, expect, it } from 'vitest';
import { fullBox, pillBox } from '../shared/overlayGeometry';
import { parseLayoutMessage } from '../shared/layoutMessage';

const vp = { width: 1280, height: 720 };
const inside = (b: { left: number; top: number; width: number; height: number }) =>
  b.left >= 0 && b.top >= 0 && b.left + b.width <= vp.width && b.top + b.height <= vp.height;

describe('overlay geometry (1280×720)', () => {
  it('full view floats top-right, 400 wide, 32 px from the edge, 12 px below the editor top', () => {
    const b = fullBox({ left: 500, top: 100, width: 700, height: 500 }, vp);
    expect(b.width).toBe(400);
    expect(b.left).toBe(1280 - 32 - 400);
    expect(b.top).toBe(112);
    expect(b.height).toBe(720 - 112 - 32);
    expect(inside(b)).toBe(true);
  });
  it('full view never starts above 72 px and is capped at 780 tall', () => {
    expect(fullBox({ left: 0, top: 10, width: 1, height: 1 }, vp).top).toBe(72);
    const tall = fullBox(null, { width: 1920, height: 1600 });
    expect(tall.height).toBe(780);
  });
  it('expanded view is 720 wide and uses the window height', () => {
    const b = fullBox({ left: 500, top: 100, width: 700, height: 500 }, vp, true);
    expect(b).toEqual({ left: 1280 - 32 - 720, top: 72, width: 720, height: 720 - 72 - 32 });
    expect(fullBox(null, { width: 1920, height: 1600 }, true).height).toBe(1600 - 72 - 32);
    expect(inside(fullBox(null, { width: 600, height: 500 }, true))).toBe(true);
  });
  it('full view stays inside a very small viewport', () => {
    const b = fullBox({ left: 0, top: 500, width: 100, height: 100 }, vp);
    expect(inside(b)).toBe(true);
  });
  it('pill sits at the editor bottom-right with a 16 px inset', () => {
    const b = pillBox({ left: 400, top: 100, width: 800, height: 500 }, vp);
    expect(b).toEqual({ left: 1200 - 16 - 360, top: 600 - 16 - 64, width: 360, height: 64 });
  });
  it('pill is clamped into the viewport', () => {
    expect(inside(pillBox({ left: 0, top: 0, width: 3000, height: 3000 }, vp))).toBe(true);
    expect(inside(pillBox({ left: -500, top: -500, width: 100, height: 100 }, vp))).toBe(true);
    expect(inside(pillBox(null, vp))).toBe(true);
  });
});

describe('LAYOUT message validator', () => {
  const origin = 'chrome-extension://abc';
  const win = {};
  const ok = { source: 'dojo-coach-panel', type: 'LAYOUT', view: 'pill' };
  it('accepts the exact shape from our iframe', () => {
    expect(parseLayoutMessage({ origin, source: win, data: ok }, origin, win)).toEqual(ok);
    for (const view of ['full', 'closed']) {
      expect(parseLayoutMessage({ origin, source: win, data: { ...ok, view } }, origin, win)?.view).toBe(view);
    }
  });
  it('rejects the wrong origin', () => {
    expect(parseLayoutMessage({ origin: 'https://kalvium.community', source: win, data: ok }, origin, win)).toBeNull();
  });
  it('rejects the wrong source window', () => {
    expect(parseLayoutMessage({ origin, source: {}, data: ok }, origin, win)).toBeNull();
    expect(parseLayoutMessage({ origin, source: win, data: ok }, origin, null)).toBeNull();
  });
  it('rejects the wrong shape', () => {
    for (const data of [null, 'x', {}, { ...ok, source: 'other' }, { ...ok, type: 'CODE' }, { ...ok, view: 'huge' }, { ...ok, view: 3 }]) {
      expect(parseLayoutMessage({ origin, source: win, data }, origin, win)).toBeNull();
    }
  });
  it('drops extra fields, so no student data can ride along', () => {
    const msg = parseLayoutMessage({ origin, source: win, data: { ...ok, code: 'secret' } }, origin, win);
    expect(msg).toEqual(ok);
  });
  it('accepts a sane content height and rounds it', () => {
    const full = { ...ok, view: 'full' };
    expect(parseLayoutMessage({ origin, source: win, data: { ...full, height: 412.6 } }, origin, win)).toEqual({ ...full, height: 413 });
  });
  it('rejects a bogus content height', () => {
    for (const height of [-5, 0, 39, 5000, Number.NaN, Infinity, '400']) {
      expect(parseLayoutMessage({ origin, source: win, data: { ...ok, view: 'full', height } }, origin, win)).toBeNull();
    }
  });
});
