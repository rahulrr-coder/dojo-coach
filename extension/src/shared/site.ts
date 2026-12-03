// The practice sites Dojo Coach works on (v3). Which site a page is on comes from its adapter.
export type Site = 'dojo' | 'leetcode' | 'hackerrank';

export const SITES: readonly Site[] = ['dojo', 'leetcode', 'hackerrank'];

export const isSite = (x: unknown): x is Site => typeof x === 'string' && (SITES as readonly string[]).includes(x);

export const SITE_LABELS: Record<Site, string> = { dojo: 'Dojo', leetcode: 'LeetCode', hackerrank: 'HackerRank' };
