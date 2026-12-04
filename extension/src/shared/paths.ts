// Which pages Dojo Coach acts on (hard rule 7): practice pages only. Tests, contests and assessments
// must be left completely alone: no DOM reading, no editor polling, no icon.
// Pure URL rules, no DOM and no chrome APIs, so the MAIN-world script and the background can use them.
// The site adapters (content/sites/*) delegate to these.

import type { Site } from './site';

// Dojo: coding workouts only. Other Dojo pages (the belt test in particular) stay untouched.
export function isWorkoutPath(pathname: string): boolean {
  return pathname === '/dojo/workout' || pathname.startsWith('/dojo/workout/');
}

// LeetCode: /problems/<slug>/ and its tabs. /contest/* (incl. /contest/<name>/problems/<slug>) is not one.
const LEETCODE_PROBLEM = /^\/problems\/[^/]+(?:\/(?:description|editorial|solutions|submissions)(?:\/.*)?)?\/?$/;
export function isLeetCodePracticePath(pathname: string): boolean {
  return LEETCODE_PROBLEM.test(pathname);
}

// HackerRank: /challenges/<slug>/problem only. Not /contests/*, not /test/*, not anything under /x/
// or with "assessment" in the path.
const HACKERRANK_PROBLEM = /^\/challenges\/[^/]+\/problem\/?$/;
export function isHackerRankPracticePath(pathname: string): boolean {
  return HACKERRANK_PROBLEM.test(pathname) && !/assessment/i.test(pathname) && !pathname.startsWith('/x/');
}

// Hostnames the extension runs on (see manifest.json).
export const HOSTS: Record<string, Site> = {
  'kalvium.community': 'dojo',
  'leetcode.com': 'leetcode',
  'www.hackerrank.com': 'hackerrank',
};

export function siteForHost(hostname: string): Site | null {
  return HOSTS[hostname] ?? null;
}

export function isPracticePath(site: Site, pathname: string): boolean {
  if (site === 'dojo') return isWorkoutPath(pathname);
  if (site === 'leetcode') return isLeetCodePracticePath(pathname);
  return isHackerRankPracticePath(pathname);
}

// True for a practice page on any supported site. Anything else (or a bad URL) is false.
export function isPracticeUrl(url: string | URL | undefined): boolean {
  if (!url) return false;
  try {
    const u = typeof url === 'string' ? new URL(url) : url;
    const site = u.protocol === 'https:' ? siteForHost(u.hostname) : null;
    return !!site && isPracticePath(site, u.pathname);
  } catch {
    return false;
  }
}
