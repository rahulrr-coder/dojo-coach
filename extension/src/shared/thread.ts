// The coach conversation for one challenge, kept in chrome.storage.local so it
// survives switching tabs or sites and closing the panel. Stays on the student's
// machine like the rest of the memory (hard rule 3).

import type { CoachResponse, Endpoint, Mode } from '../sidepanel/api';
import { isPhase, type Phase } from './ladder';

// Which request we're in and at what level.
export interface Thread {
  endpoint: Endpoint;
  mode: Mode;
  // Depth inside the current phase (start mode) or of the current failure (debug mode), 1-3.
  // 0 = a ladder phase was just opened and nothing has been shown in it yet.
  level: number;
  failure?: string; // debug threads: the failure they are about (see nextStep.failureSignature)
  // v3 thinking ladder. Missing in threads saved before v3: reads as `understand`, nothing done.
  phase?: Phase; // the phase the student is working on now
  done?: Phase[]; // phases the student has completed, in order
}

// One entry in the conversation shown to the student.
export type Entry =
  | { kind: 'coach'; reply: CoachResponse; level: number; mode: Mode; phase?: Phase }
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
    thread: v?.thread && typeof v.thread.level === 'number' ? cleanThread(v.thread) : null,
    entries: Array.isArray(v?.entries) ? v.entries : [],
    draft: typeof v?.draft === 'string' ? v.draft : '',
    savedAt: typeof v?.savedAt === 'number' ? v.savedAt : 0,
  };
}

// Drops a ladder field that isn't valid (manual edits, a newer build) instead of trusting it.
function cleanThread(t: Thread): Thread {
  const { phase, done, ...rest } = t;
  const out: Thread = { ...rest };
  if (isPhase(phase)) out.phase = phase;
  if (Array.isArray(done)) out.done = done.filter(isPhase);
  return out;
}

export async function loadThread(id: string): Promise<SavedThread> {
  const key = threadKey(id);
  const stored = await chrome.storage.local.get(key);
  return fromSaved(stored[key]);
}

export async function saveThread(id: string, saved: SavedThread): Promise<void> {
  await chrome.storage.local.set({ [threadKey(id)]: saved });
}
