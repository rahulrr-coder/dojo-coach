// The coach conversation for one challenge, kept in chrome.storage.local so it
// survives switching tabs or sites and closing the panel. Stays on the student's
// machine like the rest of the memory (hard rule 3).

import type { CoachResponse, Endpoint, Mode } from '../sidepanel/api';

// Which request we're in and at what level.
export interface Thread {
  endpoint: Endpoint;
  mode: Mode;
  level: number;
  failure?: string; // debug threads: the failure they are about (see nextStep.failureSignature)
}

// One entry in the conversation shown to the student.
export type Entry =
  | { kind: 'coach'; reply: CoachResponse; level: number; mode: Mode }
  | { kind: 'student'; text: string };

export interface SavedThread {
  thread: Thread | null;
  entries: Entry[];
  draft: string;
  savedAt: number;
}

export const MAX_ENTRIES = 40;
export const threadKey = (id: string) => `dc:thread:${id}`;

// Keeps only the newest entries so storage stays small.
export function toSaved(thread: Thread | null, entries: Entry[], draft: string, now = Date.now()): SavedThread {
  return { thread, entries: entries.slice(-MAX_ENTRIES), draft, savedAt: now };
}

// Anything malformed (older build, manual edits) reads as an empty conversation.
export function fromSaved(value: unknown): SavedThread {
  const v = value as Partial<SavedThread> | null | undefined;
  return {
    thread: v?.thread && typeof v.thread.level === 'number' ? v.thread : null,
    entries: Array.isArray(v?.entries) ? v.entries : [],
    draft: typeof v?.draft === 'string' ? v.draft : '',
    savedAt: typeof v?.savedAt === 'number' ? v.savedAt : 0,
  };
}

export async function loadThread(id: string): Promise<SavedThread> {
  const key = threadKey(id);
  const stored = await chrome.storage.local.get(key);
  return fromSaved(stored[key]);
}

export async function saveThread(id: string, saved: SavedThread): Promise<void> {
  await chrome.storage.local.set({ [threadKey(id)]: saved });
}
