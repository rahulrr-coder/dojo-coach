// The practice sites Dojo Coach works on (v3). Which site a page is on comes from its adapter.
export type Site = 'dojo' | 'leetcode' | 'hackerrank';

export const SITES: readonly Site[] = ['dojo', 'leetcode', 'hackerrank'];

export const isSite = (x: unknown): x is Site => typeof x === 'string' && (SITES as readonly string[]).includes(x);

export const SITE_LABELS: Record<Site, string> = { dojo: 'Dojo', leetcode: 'LeetCode', hackerrank: 'HackerRank' };

// Challenge keys are "<site>:<hash>" from v3 on (every dc:* storage key is built from one).
// A key without a known prefix is a pre-v3 Dojo problem.
export function siteFromKey(key: string): Site {
  const prefix = key.split(':', 1)[0];
  return isSite(prefix) && key.includes(':') ? prefix : 'dojo';
}
