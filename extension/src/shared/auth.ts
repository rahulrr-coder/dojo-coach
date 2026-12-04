// All sign-in lives here and nowhere else. The UI only calls these functions.
//
// Two modes, same functions:
// - Supabase (the build has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY): email + password accounts,
//   the profile and solved records are upserted to the `profiles` and `solved` tables.
// - Local stub (no keys): "signing in" stores a session on this device (`dc:session`), sync does nothing.
//
// Hard rule 3: only the profile reduced by `toSyncableProfile` and solve records reduced by `toSyncable`
// may ever leave the browser. Never code, hints or replies. Sync failures are logged and never thrown,
// so coaching keeps working offline.

import type { Session as SupabaseSession } from '@supabase/supabase-js';
import type { Profile } from './profile';
import type { SolvedRecord } from './solved';
import type { Site } from './site';
import { supabase } from './supabase';

export interface Session {
  userId: string;
  email: string;
  displayName: string;
}

export const SESSION_KEY = 'dc:session';

// True when this build talks to Supabase (password sign-in, "Synced to your account").
export const CLOUD = !!supabase;

// The only fields of a solve that may leave the browser: which problem, where, when, in which language,
// and how much help it took. Never the code, the hints' text or the replies.
export interface SyncableSolved {
  site: Site;
  problemId: string;
  title: string;
  solvedAt: number;
  language: string;
  hintsUsed: number;
  maxLevel: number;
  unaided: boolean;
  runs: number;
  timeToSolveMs: number;
}

// The single choke point for hard rule 3: whatever a SolvedRecord holds, only these fields pass.
export function toSyncable(records: SolvedRecord[]): SyncableSolved[] {
  return records.map((r) => ({
    site: r.site,
    problemId: r.id,
    title: r.title,
    solvedAt: r.solvedAt,
    language: r.language,
    hintsUsed: r.hintsUsed,
    maxLevel: r.maxLevel,
    unaided: r.unaided,
    runs: r.runs,
    timeToSolveMs: r.timeToSolveMs,
  }));
}

// Only these profile fields may be synced.
export function toSyncableProfile(p: Profile): Profile {
  return { skillLevel: p.skillLevel, displayName: p.displayName, email: p.email };
}

// One `solved` row. `solved_at` is an ISO string; user_id comes from the session.
export function toSolvedRow(userId: string, s: SyncableSolved) {
  return {
    user_id: userId,
    site: s.site,
    problem_id: s.problemId,
    title: s.title,
    solved_at: new Date(s.solvedAt).toISOString(),
    language: s.language,
    hints_used: s.hintsUsed,
    max_level: s.maxLevel,
    unaided: s.unaided,
    runs: s.runs,
    time_to_solve_ms: s.timeToSolveMs,
  };
}

// Supabase's messages, in the panel's words.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('already exists'))
    return 'That email already has an account.';
  if (m.includes('password') && (m.includes('at least') || m.includes('6 characters'))) return 'Password must be at least 6 characters.';
  if (m.includes('email') && m.includes('invalid')) return 'Enter a valid email address.';
  if (m.includes('fetch') || m.includes('network')) return 'Could not reach the server. Check your connection.';
  return 'Could not sign in. Try again.';
}

function readSession(value: unknown): Session | null {
  const v = value as Partial<Session> | null | undefined;
  return v && typeof v.userId === 'string' && typeof v.email === 'string'
    ? { userId: v.userId, email: v.email, displayName: typeof v.displayName === 'string' ? v.displayName : '' }
    : null;
}

function fromSupabase(s: SupabaseSession | null): Session | null {
  if (!s?.user) return null;
  const meta = s.user.user_metadata ?? {};
  // Email sign-up stores display_name; Google gives full_name / name.
  const name = [meta.display_name, meta.full_name, meta.name].find((v) => typeof v === 'string' && v.trim());
  return { userId: s.user.id, email: s.user.email ?? '', displayName: typeof name === 'string' ? name.trim().slice(0, 60) : '' };
}

export async function getSession(): Promise<Session | null> {
  if (supabase) return fromSupabase((await supabase.auth.getSession()).data.session);
  const stored = await chrome.storage.local.get(SESSION_KEY);
  return readSession(stored[SESSION_KEY]);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkEmail(email: string): string {
  const clean = email.trim();
  if (!EMAIL.test(clean)) throw new Error('Enter a valid email address.');
  return clean;
}

// Supabase: password sign-in. Stub: stores a local session (the password is ignored).
// Throws an Error with a short readable message.
export async function signIn(email: string, password: string, displayName: string): Promise<Session> {
  const clean = checkEmail(email);
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: clean, password });
    if (error || !data.session) throw new Error(friendlyAuthError(error?.message ?? ''));
    return fromSupabase(data.session)!;
  }
  const session: Session = { userId: `local:${clean.toLowerCase()}`, email: clean, displayName: displayName.trim().slice(0, 60) };
  await chrome.storage.local.set({ [SESSION_KEY]: session });
  return session;
}

// Supabase only: Google, through Chrome's own sign-in window (a panel can't follow a redirect).
// Supabase returns to https://<extension-id>.chromiumapp.org/ with a one-time code (PKCE), which is
// swapped for a session here. That URL must be in Supabase's redirect allow-list.
export async function signInWithGoogle(): Promise<Session> {
  if (!supabase) throw new Error('Google sign-in needs the Supabase build.');
  const redirectTo = chrome.identity.getRedirectURL();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) throw new Error('Could not start Google sign-in. Try again.');
  let returned: string | undefined;
  try {
    returned = await chrome.identity.launchWebAuthFlow({ url: data.url, interactive: true });
  } catch {
    throw new Error('Google sign-in was closed before it finished.');
  }
  const back = new URL(returned ?? '');
  const code = back.searchParams.get('code');
  if (!code) throw new Error(back.searchParams.get('error_description') || 'Google sign-in did not finish. Try again.');
  const swap = await supabase.auth.exchangeCodeForSession(code);
  if (swap.error || !swap.data.session) throw new Error(friendlyAuthError(swap.error?.message ?? ''));
  return fromSupabase(swap.data.session)!;
}

// Supabase only: a new account (email confirmation is off, so it signs in at once).
export async function signUp(email: string, password: string, displayName: string): Promise<Session> {
  const clean = checkEmail(email);
  if (!supabase) return signIn(clean, password, displayName);
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  const { data, error } = await supabase.auth.signUp({
    email: clean,
    password,
    options: { data: { display_name: displayName.trim().slice(0, 60) } },
  });
  if (error) throw new Error(friendlyAuthError(error.message));
  // Supabase answers a sign-up for an existing email with a user that has no identities.
  if (!data.session || data.user?.identities?.length === 0) throw new Error('That email already has an account.');
  return fromSupabase(data.session)!;
}

// Signing out keeps all local data: it is the student's own machine.
export async function signOut(): Promise<void> {
  if (supabase) {
    await supabase.auth.signOut();
    return;
  }
  await chrome.storage.local.remove(SESSION_KEY);
}

// Calls back whenever the session changes (this or another panel). Returns an unsubscribe.
export function onAuthChange(cb: (s: Session | null) => void): () => void {
  if (supabase) {
    const client = supabase;
    const { data } = client.auth.onAuthStateChange((_event, s) => cb(fromSupabase(s)));
    // Supabase only tells this page; a sign-in from another tab's panel shows up as a storage change.
    const onStore = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && Object.keys(changes).some((k) => k.startsWith('sb-'))) {
        void client.auth.getSession().then(({ data: d }) => cb(fromSupabase(d.session)));
      }
    };
    chrome.storage.onChanged.addListener(onStore);
    return () => {
      data.subscription.unsubscribe();
      chrome.storage.onChanged.removeListener(onStore);
    };
  }
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[SESSION_KEY]) cb(readSession(changes[SESSION_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

async function userId(): Promise<string | null> {
  return supabase ? ((await supabase.auth.getSession()).data.session?.user.id ?? null) : null;
}

export async function syncProfile(p: Profile): Promise<void> {
  const id = await userId();
  if (!supabase || !id) return;
  const safe = toSyncableProfile(p);
  try {
    const { error } = await supabase
      .from('profiles')
      .upsert({ id, display_name: safe.displayName, skill_level: safe.skillLevel, updated_at: new Date().toISOString() });
    if (error) console.warn('[dojo-coach] profile sync failed:', error.message);
  } catch (err) {
    console.warn('[dojo-coach] profile sync failed:', err);
  }
}

export async function syncSolved(records: SolvedRecord[]): Promise<void> {
  const id = await userId();
  if (!supabase || !id || records.length === 0) return;
  const rows = toSyncable(records).map((s) => toSolvedRow(id, s));
  try {
    const { error } = await supabase.from('solved').upsert(rows, { onConflict: 'user_id,site,problem_id' });
    if (error) console.warn('[dojo-coach] solved sync failed:', error.message);
  } catch (err) {
    console.warn('[dojo-coach] solved sync failed:', err);
  }
}

// The signed-in user's solves on any machine (just enough to count them). [] when offline or signed out.
export interface RemoteSolved {
  site: Site;
  problemId: string;
  language: string;
  hintsUsed: number;
  unaided: boolean;
}

export async function loadRemoteSolved(): Promise<RemoteSolved[]> {
  if (!supabase || !(await userId())) return [];
  try {
    const { data, error } = await supabase.from('solved').select('site, problem_id, language, hints_used, unaided');
    if (error) throw error;
    return (data ?? []).map((r) => ({
      site: r.site as Site,
      problemId: r.problem_id as string,
      language: (r.language as string | null) ?? '',
      hintsUsed: (r.hints_used as number | null) ?? 0,
      unaided: !!r.unaided,
    }));
  } catch (err) {
    console.warn('[dojo-coach] could not load solved:', err);
    return [];
  }
}

// The signed-in user's saved profile row, or null (none yet, offline, or stub mode).
export async function loadRemoteProfile(): Promise<{ displayName: string; skillLevel: string | null } | null> {
  const id = await userId();
  if (!supabase || !id) return null;
  try {
    const { data, error } = await supabase.from('profiles').select('display_name, skill_level').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? { displayName: (data.display_name as string | null) ?? '', skillLevel: (data.skill_level as string | null) ?? null } : null;
  } catch (err) {
    console.warn('[dojo-coach] could not load profile:', err);
    return null;
  }
}
