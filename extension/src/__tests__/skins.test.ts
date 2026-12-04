import { describe, expect, it } from 'vitest';
import {
  contrast,
  isSkinOverride,
  nextOverride,
  overlayVars,
  overrideLabel,
  panelVars,
  siteFromQuery,
  SKINS,
  skinFor,
} from '../shared/skins';
import { SITES } from '../shared/site';

describe('skinFor(site, override)', () => {
  it('follows the page by default, with the right name', () => {
    expect(skinFor('dojo').name).toBe('Dojo Coach');
    expect(skinFor('leetcode').name).toBe('LeetCode Coach');
    expect(skinFor('hackerrank', null).name).toBe('HackerRank Coach');
    expect(skinFor('leetcode', undefined).site).toBe('leetcode');
  });

  it('an override wins over the page, and anything invalid is ignored', () => {
    expect(skinFor('dojo', 'hackerrank').name).toBe('HackerRank Coach');
    expect(skinFor('leetcode', 'dojo').site).toBe('dojo');
    expect(skinFor('leetcode', 'codeforces').site).toBe('leetcode');
    expect(isSkinOverride('leetcode')).toBe(true);
    expect(isSkinOverride('toString')).toBe(false);
  });

  it('has the palette, scan variant and log prompt from the plan', () => {
    expect(SKINS.dojo).toMatchObject({ ink: '#0E0D13', accent: '#EF3837', second: '#F0B847', scan: 'sweep', logPrompt: 'coach' });
    expect(SKINS.leetcode).toMatchObject({ ink: '#1A1A1A', accent: '#FFA116', second: '#2CBB5D', scan: 'sweep', logPrompt: 'leet-coach' });
    expect(SKINS.hackerrank).toMatchObject({ ink: '#0E141E', accent: '#00EA64', second: '#39C6FF', scan: 'sweep', logPrompt: 'hr-coach' });
  });
});

describe('the demo skin switcher cycles Dojo -> LeetCode -> HackerRank -> Auto', () => {
  it('steps through the states and wraps', () => {
    const seen = [];
    let o = nextOverride(null);
    for (let i = 0; i < 4; i++, o = nextOverride(o)) seen.push(o);
    expect(seen).toEqual(['dojo', 'leetcode', 'hackerrank', null]);
  });
  it('labels the chip', () => {
    expect(overrideLabel('dojo')).toBe('Skin: Dojo');
    expect(overrideLabel('hackerrank')).toBe('Skin: HackerRank');
    expect(overrideLabel(null)).toBe('Skin: Auto');
  });
});

describe('contrast of the text on an accent button', () => {
  it('is at least 4.5:1 on LeetCode (dark on orange) and HackerRank (dark on green)', () => {
    expect(contrast(SKINS.leetcode.onAccent, SKINS.leetcode.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(SKINS.hackerrank.onAccent, SKINS.hackerrank.accent)).toBeGreaterThanOrEqual(4.5);
  });
  it("Dojo's white on Kalvium red is the v2 look: about 4:1 (see the PR's decisions to review)", () => {
    const r = contrast(SKINS.dojo.onAccent, SKINS.dojo.accent);
    expect(r).toBeGreaterThan(3.9);
    expect(r).toBeLessThan(4.5);
  });
  it('the accent-coloured labels are readable on the ink in every skin', () => {
    for (const site of SITES) expect(contrast(SKINS[site].accentText, SKINS[site].ink)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('css variables', () => {
  it('panel and overlay variables carry the skin colours', () => {
    expect(panelVars(SKINS.leetcode)).toMatchObject({ '--red': '#FFA116', '--gold': '#2CBB5D', '--ink': '#1A1A1A', '--on-accent': '#1A1A1A' });
    expect(overlayVars(SKINS.hackerrank)).toEqual({
      '--dc-ink': '#0E141E',
      '--dc-accent': '#00EA64',
      '--dc-second': '#39C6FF',
      '--dc-on-accent': '#0E141E',
    });
  });
  it('the iframe URL names the site; missing or bad means Dojo', () => {
    expect(siteFromQuery('?mode=overlay&site=leetcode')).toBe('leetcode');
    expect(siteFromQuery('?mode=overlay')).toBe('dojo');
    expect(siteFromQuery('?site=evil')).toBe('dojo');
  });
});
