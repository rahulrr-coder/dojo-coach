// Message shapes shared by the content scripts and the side panel.

// window.postMessage between the MAIN-world and isolated-world scripts.
export const MAIN_SOURCE = 'dojo-coach-main';
export const ISOLATED_SOURCE = 'dojo-coach-isolated';

export type MainToIsolated = { source: typeof MAIN_SOURCE; type: 'CODE'; code: string | null };
export type IsolatedToMain = { source: typeof ISOLATED_SOURCE; type: 'REQUEST_CODE' };

// chrome.runtime messages between the isolated script and the side panel.
export interface TestResult {
  passed: number;
  total: number;
  text: string;
}

export interface DojoSnapshot {
  url: string;
  challengeKey: string;
  title: string;
  statement: string;
  code: string | null; // null until Monaco has loaded
  testResult: TestResult | null; // null until the student runs the tests
  updatedAt: number;
}

export type PanelMessage =
  | { type: 'DOJO_SNAPSHOT'; snapshot: DojoSnapshot }
  | { type: 'DOJO_GET_SNAPSHOT' };
