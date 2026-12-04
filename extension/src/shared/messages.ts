import type { Language } from './language';
import type { Site } from './site';

// Message shapes shared by the content scripts and the side panel.

// window.postMessage between the MAIN-world and isolated-world scripts.
export const MAIN_SOURCE = 'dojo-coach-main';
export const ISOLATED_SOURCE = 'dojo-coach-isolated';

export type MainToIsolated = {
  source: typeof MAIN_SOURCE;
  type: 'CODE';
  code: string | null;
  language: string | null; // Monaco's language id for the current model, e.g. 'python', 'cpp'
};
export type IsolatedToMain = { source: typeof ISOLATED_SOURCE; type: 'REQUEST_CODE' };

// chrome.runtime messages between the isolated script and the side panel.

// Field names follow the API contract's `challenge` where they overlap.
export interface Challenge {
  id: string; // short hash of the statement; changes => new challenge
  label: string; // "Challenge #1"
  title: string; // "Challenge #1: <first sentence>"
  statement: string; // description before the first section heading
  inputFormat: string;
  outputFormat: string;
  constraints: string; // "Constraints" + "Note" sections
  examples: string;
}

export interface TestCase {
  hidden: boolean; // "This is a hidden test case": fields stay empty
  input: string;
  expectedOutput: string;
  output: string;
  compilerMessage?: string; // Dojo's "Compiler Message" box, when a compile error is shown
}

export interface TestResult {
  passed: number;
  total: number;
  text: string;
  // Dojo's "didn't pass all the required checks" text (e.g. a banned function), '' when none.
  // Such a run is NOT solved even when passed === total.
  checksFailed?: string;
  selectedCase: TestCase | null; // the test-case tab currently shown
}

export interface DojoSnapshot {
  site?: Site; // which site the page is on; missing = 'dojo' (an older content script)
  build: string; // BUILD_ID of the content script; differs from the panel's when the tab is stale
  url: string;
  challengeKey: string; // = challenge.id, or '' when no challenge is found
  challenge: Challenge | null; // null until the "Challenge #N" label is found
  code: string | null; // null until Monaco has loaded
  language: Language; // from Monaco, else the page, else 'python' (Dojo only)
  // false when the editor's language isn't one of ours (on LeetCode/HackerRank): the panel says so and
  // sends nothing (hard rule 6). Missing = supported (an older content script).
  languageSupported?: boolean;
  testResult: TestResult | null; // null until the student runs the tests
  // "Try it first" (shared/attempt.ts): own code written, and tests run with it.
  attempt: { edited: boolean; unlocked: boolean };
  openedHints: string[]; // Dojo hints the student has already opened (never clicks "View Hint")
  updatedAt: number;
}

export type PanelMessage =
  | { type: 'DOJO_SNAPSHOT'; snapshot: DojoSnapshot }
  | { type: 'DOJO_GET_SNAPSHOT' };

// iframe (overlay panel) -> Dojo page, via window.parent.postMessage. Layout only: no student data.
export const PANEL_SOURCE = 'dojo-coach-panel';
export type LayoutView = 'full' | 'pill' | 'closed';
// `height`: the app's content height in px (full view only), so the frame can hug its content.
export type LayoutMessage = { source: typeof PANEL_SOURCE; type: 'LAYOUT'; view: LayoutView; height?: number; wide?: boolean };

// Page -> panel: the toolbar icon was clicked.
export type PageToolbarMessage = { type: 'TOGGLE_OVERLAY' };

// Page -> overlay iframe: keeps the app's view in step with the frame (no student data).
export const HOST_SOURCE = 'dojo-coach-host';
export type HostViewMessage = { source: typeof HOST_SOURCE; type: 'VIEW'; view: 'full' | 'closed' | 'pill' };

// Overlay iframe -> background: "which tab am I in?" (an iframe can't ask chrome.tabs itself).
export type WhoAmIMessage = { type: 'WHO_AM_I' };
