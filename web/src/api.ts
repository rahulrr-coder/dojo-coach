// Every Supabase call the web app makes, in one file. Each returns plain data or throws an Error
// with a readable message. Only `profiles` (display name, skill level) and `solved` rows are touched:
// never code, hints or replies (hard rule 3). Row-level security limits every read and write to the
// signed-in user; the `.eq` filters below only pick rows, they are not the safety net.
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { friendlyAuthError, friendlyDataError } from './lib/errors';
import { isSkillLevel, type SkillLevel } from './lib/format';

export interface Profile {
  displayName: string;
  skillLevel: SkillLevel | null;
}

export interface SolvedRow {
  site: string;
  problemId: string;
  title: string;
  solvedAt: Date;
  language: string;
  hintsUsed: number;
  maxLevel: number;
  unaided: boolean;
  runs: number;
  timeToSolveMs: number;
}

function client() {
  if (!supabase) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in web/.env');
  return supabase;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkCredentials(email: string, password: string): string {
  const clean = email.trim();
  if (!EMAIL.test(clean)) throw new Error('Enter a valid email address.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  return clean;
}

export async function signIn(email: string, password: string): Promise<Session> {
  const clean = checkCredentials(email, password);
  let result;
  try {
    result = await client().auth.signInWithPassword({ email: clean, password });
  } catch (e) {
    throw new Error(friendlyAuthError(String((e as Error)?.message ?? e)));
  }
  const { data, error } = result;
  if (error || !data.session) throw new Error(friendlyAuthError(error?.message ?? ''));
  return data.session;
}

// Email confirmation is off in the project, so a new account is signed in at once.
export async function signUp(email: string, password: string, displayName: string): Promise<Session> {
  const clean = checkCredentials(email, password);
  const name = displayName.trim().slice(0, 60);
  let result;
  try {
    result = await client().auth.signUp({ email: clean, password, options: { data: { display_name: name } } });
  } catch (e) {
    throw new Error(friendlyAuthError(String((e as Error)?.message ?? e)));
  }
  const { data, error } = result;
  if (error) throw new Error(friendlyAuthError(error.message));
  // Supabase answers a sign-up for an existing email with a user that has no identities and no session.
  if (!data.session || data.user?.identities?.length === 0) throw new Error('That email already has an account.');
  return data.session;
}

// Google: Supabase sends the browser to Google and back to this page with a one-time code, which
// the client swaps for a session on load (detectSessionInUrl). This page's URL must be in Supabase's
// redirect allow-list.
export async function signInWithGoogle(): Promise<void> {
  const { error } = await client().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error('Could not start Google sign-in. Try again.');
}

export async function signOut(): Promise<void> {
  const { error } = await client().auth.signOut();
  if (error) throw new Error(friendlyAuthError(error.message));
}

// Null when the account has no profiles row yet (the extension makes it on first sign-in).
export async function loadProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await client().from('profiles').select('display_name, skill_level').eq('id', userId).maybeSingle();
  if (error) throw new Error(friendlyDataError(error.message));
  if (!data) return null;
  const row = data as { display_name: unknown; skill_level: unknown };
  return {
    displayName: typeof row.display_name === 'string' ? row.display_name : '',
    skillLevel: isSkillLevel(row.skill_level) ? row.skill_level : null,
  };
}

export async function saveProfile(userId: string, profile: Profile): Promise<Profile> {
  const displayName = profile.displayName.trim();
  if (displayName.length < 1) throw new Error('Enter a display name.');
  if (displayName.length > 60) throw new Error('Keep the display name to 60 characters.');
  if (profile.skillLevel !== null && !isSkillLevel(profile.skillLevel)) throw new Error('Pick a skill level.');
  const { error } = await client()
    .from('profiles')
    .upsert({ id: userId, display_name: displayName, skill_level: profile.skillLevel, updated_at: new Date().toISOString() });
  if (error) throw new Error(friendlyDataError(error.message));
  return { displayName, skillLevel: profile.skillLevel };
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

// Newest first. Null numbers become 0, null booleans false, a null language ''.
export async function loadSolved(): Promise<SolvedRow[]> {
  const { data, error } = await client()
    .from('solved')
    .select('site, problem_id, title, solved_at, language, hints_used, max_level, unaided, runs, time_to_solve_ms')
    .order('solved_at', { ascending: false });
  if (error) throw new Error(friendlyDataError(error.message));
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    site: typeof r.site === 'string' ? r.site : '',
    problemId: typeof r.problem_id === 'string' ? r.problem_id : '',
    title: typeof r.title === 'string' && r.title ? r.title : 'Untitled problem',
    solvedAt: new Date(typeof r.solved_at === 'string' ? r.solved_at : 0),
    language: typeof r.language === 'string' ? r.language : '',
    hintsUsed: num(r.hints_used),
    maxLevel: num(r.max_level),
    unaided: r.unaided === true,
    runs: num(r.runs),
    // bigint can arrive as a string from PostgREST.
    timeToSolveMs: num(typeof r.time_to_solve_ms === 'string' ? Number(r.time_to_solve_ms) : r.time_to_solve_ms),
  }));
}

// Removes the user's solved rows, then their profile row. The auth account stays: deleting it needs
// the service key, which never goes in a browser.
export async function deleteMyProgress(userId: string): Promise<void> {
  const solved = await client().from('solved').delete().eq('user_id', userId);
  if (solved.error) throw new Error(friendlyDataError(solved.error.message));
  const profile = await client().from('profiles').delete().eq('id', userId);
  if (profile.error) throw new Error(friendlyDataError(profile.error.message));
}
