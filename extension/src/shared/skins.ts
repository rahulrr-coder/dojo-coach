// One skin per site, picked automatically from the page: name, palette, scan variant, the prompt
// shown in the thinking log. Colours are starting values taken from each site's general look; tune them
// against the live site. NEVER copy a site's logo, wordmark or icon: every skin uses our own mark,
// recoloured with these colours.
//
// In the panel `--red` means "accent" (the main button, the mark) and `--gold` means "second"
// (progress, "your move", brackets); the names stayed so the stylesheet didn't have to be rewritten.

import type { Site } from './site';
import { isSite, SITE_LABELS } from './site';

export type ScanVariant = 'sweep' | 'drop' | 'pulse';

export interface Skin {
  site: Site;
  name: string; // "Dojo Coach", "LeetCode Coach", "HackerRank Coach"
  ink: string; // panel background
  accent: string; // main button, mark
  accentHover: string;
  accentText: string; // accent used as text on the ink (labels), lighter for contrast
  onAccent: string; // text on an accent button
  second: string; // progress, "your move", brackets, scan
  scan: ScanVariant;
  logPrompt: string; // "$ coach think"
}

export const SKINS: Record<Site, Skin> = {
  dojo: {
    site: 'dojo',
    name: 'Dojo Coach',
    ink: '#0E0D13',
    accent: '#EF3837', // Kalvium red
    accentHover: '#FF4D4C',
    accentText: '#FF7A79',
    onAccent: '#FFFFFF',
    second: '#F0B847', // Dojo gold
    scan: 'sweep',
    logPrompt: 'coach',
  },
  leetcode: {
    site: 'leetcode',
    name: 'LeetCode Coach',
    ink: '#1A1A1A',
    accent: '#FFA116',
    accentHover: '#FFB84D',
    accentText: '#FFB84D',
    onAccent: '#1A1A1A',
    second: '#2CBB5D',
    scan: 'sweep',
    logPrompt: 'leet-coach',
  },
  hackerrank: {
    site: 'hackerrank',
    name: 'HackerRank Coach',
    ink: '#0E141E',
    accent: '#00EA64',
    accentHover: '#3DF28A',
    accentText: '#5BF29A',
    onAccent: '#0E141E',
    second: '#39C6FF',
    scan: 'sweep',
    logPrompt: 'hr-coach',
  },
};

// Demo mode (VITE_DEMO_MODE=true) can force a skin on any page, for the pitch. It changes looks only.
export const SKIN_OVERRIDE_KEY = 'dc:skinOverride';
export type SkinOverride = Site | null; // null = Auto (follow the page)

export const isSkinOverride = (x: unknown): x is Site => isSite(x);

export function skinFor(site: Site, override?: SkinOverride | string | null): Skin {
  return SKINS[isSkinOverride(override) ? override : site];
}

// The chip's next state: Dojo -> LeetCode -> HackerRank -> Auto -> Dojo ...
export function nextOverride(current: SkinOverride): SkinOverride {
  if (current === null) return 'dojo';
  if (current === 'dojo') return 'leetcode';
  if (current === 'leetcode') return 'hackerrank';
  return null;
}

// "Skin: Dojo", "Skin: Auto".
export const overrideLabel = (override: SkinOverride) => `Skin: ${override ? SITE_LABELS[override] : 'Auto'}`;

// The CSS custom properties a skin sets (on <html> in the panel, on the host in the overlay's shadow root).
export function panelVars(skin: Skin): Record<string, string> {
  return {
    '--ink': skin.ink,
    '--red': skin.accent,
    '--red-dark': skin.accentHover,
    '--red-text': skin.accentText,
    '--on-accent': skin.onAccent,
    '--gold': skin.second,
  };
}
export function overlayVars(skin: Skin): Record<string, string> {
  return {
    '--dc-ink': skin.ink,
    '--dc-accent': skin.accent,
    '--dc-second': skin.second,
    '--dc-on-accent': skin.onAccent,
  };
}

// WCAG contrast ratio of two #RRGGBB colours (text on an accent button must be at least 4.5).
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The site the panel/overlay is for: ?site=leetcode in the iframe URL (set by overlay.ts), else Dojo.
export function siteFromQuery(search: string): Site {
  const v = new URLSearchParams(search).get('site');
  return isSkinOverride(v) ? v : 'dojo';
}
