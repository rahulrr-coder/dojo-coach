// Labels and formatting. Each copied piece names its source in the extension; the two builds stay independent.

export type Site = 'dojo' | 'leetcode' | 'hackerrank';
export type SkillLevel = 'beginner' | 'intermediate' | 'advanced';
export type Language = 'python' | 'cpp' | 'java' | 'javascript';

// Copied from extension/src/shared/site.ts (SITES, SITE_LABELS).
export const SITES: readonly Site[] = ['dojo', 'leetcode', 'hackerrank'];
export const SITE_LABELS: Record<Site, string> = { dojo: 'Dojo', leetcode: 'LeetCode', hackerrank: 'HackerRank' };
export const siteLabel = (site: string) => (SITES as readonly string[]).includes(site) ? SITE_LABELS[site as Site] : site;

// Copied from extension/src/shared/profile.ts (SKILL_LEVELS, SKILL_LABELS, SKILL_BLURBS).
export const SKILL_LEVELS: readonly SkillLevel[] = ['beginner', 'intermediate', 'advanced'];
export const isSkillLevel = (x: unknown): x is SkillLevel => typeof x === 'string' && (SKILL_LEVELS as readonly string[]).includes(x);
export const SKILL_LABELS: Record<SkillLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};
export const SKILL_BLURBS: Record<SkillLevel, string> = {
  beginner: "I'm new to this. Explain terms and go slow.",
  intermediate: 'I know the basics. Nudge me.',
  advanced: 'Keep it short. Challenge me.',
};

// Copied from extension/src/shared/language.ts (aliases, VERSIONED, normalizeLanguage, LANGUAGE_LABELS).
const ALIASES: Record<string, Language> = {
  python: 'python',
  python3: 'python',
  py: 'python',
  cpp: 'cpp',
  'c++': 'cpp',
  cplusplus: 'cpp',
  java: 'java',
  javascript: 'javascript',
  js: 'javascript',
  node: 'javascript',
  nodejs: 'javascript',
  'node.js': 'javascript',
};
const VERSIONED: Array<[RegExp, Language]> = [
  [/^(?:python|pypy)\s*\d*(?:\.\d+)*$/, 'python'],
  [/^c\+\+\s*\d*$/, 'cpp'],
  [/^java\s*\d*$/, 'java'],
  [/^(?:javascript|js)\s*\((?:node\.?js)\)$/, 'javascript'],
];
export function normalizeLanguage(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const exact = Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : undefined;
  if (exact) return exact;
  return VERSIONED.find(([re]) => re.test(key))?.[1] ?? null;
}
export const LANGUAGE_LABELS: Record<Language, string> = {
  python: 'Python',
  cpp: 'C++',
  java: 'Java',
  javascript: 'JavaScript',
};
// Not copied: a known language gets its label, anything else is shown as recorded.
export function languageLabel(raw: string): string {
  const lang = normalizeLanguage(raw);
  return lang ? LANGUAGE_LABELS[lang] : raw || 'Unknown';
}

// Copied from extension/src/shared/solved.ts (formatDuration). "4 min", "1 h 5 min", "40 s".
export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

// Not copied: "just now", "5 min ago", "3 h ago", "2 days ago" (under a week), else the date.
export function relativeDate(when: Date, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - when.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  return when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
