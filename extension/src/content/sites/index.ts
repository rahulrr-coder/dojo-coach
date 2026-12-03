// Picks the adapter for the page the content script runs on, by hostname.
// `isPracticeUrl` (pure, no DOM) lives in shared/paths.ts so the background and the MAIN-world
// script can use it too; it is re-exported here for convenience.

import { siteForHost } from '../../shared/paths';
import { dojoAdapter } from './dojo';
import { hackerrankAdapter } from './hackerrank';
import { leetcodeAdapter } from './leetcode';
import type { SiteAdapter } from './types';

export { isPracticeUrl } from '../../shared/paths';

const ADAPTERS = { dojo: dojoAdapter, leetcode: leetcodeAdapter, hackerrank: hackerrankAdapter } as const;

// `null` for any other host (the content scripts only run on the three below, so this is a guard).
export function adapterFor(loc: Pick<Location, 'hostname'>): SiteAdapter | null {
  const site = siteForHost(loc.hostname);
  return site ? ADAPTERS[site] : null;
}
