// All sign-in lives here and nowhere else. The UI only calls these functions.
//
// TONIGHT this is a local stub: "signing in" stores a session on this device (`dc:session`) and the
// two sync functions do nothing. Supabase drops in here: see docs/PLAN-v3.md, Morning, step 3.
// Swap the bodies of getSession / signIn / signOut / syncProfile / syncSolved; keep the signatures,
// and the UI does not change. (Do not add @supabase/supabase-js until then.)
//
// Hard rule 3: only the profile (display name, email, skill level) and per-platform solved records
// reduced by `toSyncable` below may ever be passed to the cloud. Never code, hints or replies.

import type { Profile } from './profile';
import type { SolvedRecord } from './solved';
import type { Site } from './site';

export interface Session {
  userId: string;
  email: string;
  displayName: string;
}

export const SESSION_KEY = 'dc:session';

// The only fields of a solve that may leave the browser: which problem, where, when, how many hints.
export interface SyncableSolved {
  site: Site;
  problemId: string;
  title: string;
  solvedAt: number;
  hintsUsed: number;
}

// The single choke point for hard rule 3: whatever a SolvedRecord holds, only these fields pass.
export function toSyncable(records: SolvedRecord[]): SyncableSolved[] {
  return records.map((r) => ({
    site: r.site,
    problemId: r.id,
    title: r.title,
    solvedAt: r.solvedAt,
    hintsUsed: r.hintsUsed,
  }));
}

// Only these profile fields may be synced.
export function toSyncableProfile(p: Profile): Profile {
  return { skillLevel: p.skillLevel, displayName: p.displayName, email: p.email };
}

function readSession(value: unknown): Session | null {
  const v = value as Partial<Session> | null | undefined;
  return v && typeof v.userId === 'string' && typeof v.email === 'string'
    ? { userId: v.userId, email: v.email, displayName: typeof v.displayName === 'string' ? v.displayName : '' }
    : null;
}

export async function getSession(): Promise<Session | null> {
  const stored = await chrome.storage.local.get(SESSION_KEY);
  return readSession(stored[SESSION_KEY]);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Stub: stores a local session. Throws a readable Error for an email that can't be one.
export async function signIn(email: string, displayName: string): Promise<Session> {
  const clean = email.trim();
  if (!EMAIL.test(clean)) throw new Error('Enter a valid email address.');
  const session: Session = { userId: `local:${clean.toLowerCase()}`, email: clean, displayName: displayName.trim().slice(0, 60) };
  await chrome.storage.local.set({ [SESSION_KEY]: session });
  return session;
}

// Signing out keeps all local data: it is the student's own machine.
export async function signOut(): Promise<void> {
  await chrome.storage.local.remove(SESSION_KEY);
}

// Calls back now and then whenever the session changes (this or another panel). Returns an unsubscribe.
export function onAuthChange(cb: (s: Session | null) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[SESSION_KEY]) cb(readSession(changes[SESSION_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

// Stubs: no-ops tonight. Supabase: upsert `profiles` / `solved`.
export async function syncProfile(p: Profile): Promise<void> {
  void toSyncableProfile(p);
}
export async function syncSolved(records: SolvedRecord[]): Promise<void> {
  void toSyncable(records);
}
