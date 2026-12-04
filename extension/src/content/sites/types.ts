// One adapter per site fills the same snapshot, so the panel, memory, coaching and backend don't care
// which site the student is on. Every read must fail soft: a missing element returns empty/null,
// never throws. Never click anything on the host page (hard rule 5); read only what is visible.

import type { Challenge, TestResult } from '../../shared/messages';
import type { Site } from '../../shared/site';

export type { Site };

// "Try it first" watches test runs through this. `score` is "passed/total" (plus "!" when a required
// check failed), or '' when no finished result is on the page. `running` while the site judges.
export interface RunState {
  running: boolean;
  score: string;
}

export interface Regions {
  problem: Element | null;
  code: Element | null;
  tests: Element | null;
}

export interface SiteAdapter {
  site: Site;
  isPracticePage(url: URL): boolean; // hard rule 7 lives here
  editorSelector: string; // '.monaco-editor' for all three
  // The challenge as the page shows it. `id` is the site's own id (Dojo: statement hash, others: the
  // URL slug); the content script adds the "<site>:" prefix.
  readChallenge(): Challenge | null;
  readTestResult(): TestResult | null;
  readOpenedHints(challengeId: string): string[]; // [] if the site has none
  languageFromPage(): string | null; // raw text, used after Monaco's language id
  runState(): RunState | null; // null = can't tell
  regions(): Regions; // what the scan points at
  // false = we never read the editor here (HackerRank blocks extensions from it). Try-first then
  // unlocks after the student's first run, and the coach works from the problem and test results.
  readsCode?: false;
}
