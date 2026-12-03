// HackerRank adapter. PLACEHOLDER until task S7: it only knows which pages are practice pages
// (hard rule 7), and every read returns empty.
import { isHackerRankPracticePath } from '../../shared/paths';
import { EDITOR_SELECTOR } from './dom';
import type { SiteAdapter } from './types';

export const hackerrankAdapter: SiteAdapter = {
  site: 'hackerrank',
  isPracticePage: (url) => isHackerRankPracticePath(url.pathname),
  editorSelector: EDITOR_SELECTOR,
  readChallenge: () => null,
  readTestResult: () => null,
  readOpenedHints: () => [],
  languageFromPage: () => null,
  runState: () => null,
  regions: () => ({ problem: null, code: null, tests: null }),
};
