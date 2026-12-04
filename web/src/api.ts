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

// ---------- Squads and leaderboards ----------
// Created and joined through database functions (supabase/migrations/20261204_squads.sql). Other
// students only ever see a display name and scores: never problems, code or emails.

export interface Squad {
  id: string;
  name: string;
  code: string;
  members: number;
  mine: boolean; // you created it
}

export interface BoardRow {
  rank: number;
  name: string;
  points: number;
  solved: number;
  unaided: number;
  isMe: boolean;
}

// The database raises plain sentences ('Squad not found'); keep those, hide anything technical.
const SQUAD_MESSAGES = ['Squad not found', 'Squad is full', 'Not a member', 'You can own at most 10 squads', 'Only Kalvium accounts can create squads', 'Only Kalvium accounts can use mentor tools', 'Not your squad', 'You cannot remove yourself', 'This squad is invite-only. Ask your mentor to add your email.', 'An invite list can hold at most 200 emails'];
function squadError(message: string): Error {
  const known = SQUAD_MESSAGES.find((m) => message.includes(m));
  return new Error(known ?? friendlyDataError(message));
}

async function rpc(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw squadError(error.message);
  return data;
}

export async function createSquad(name: string): Promise<{ id: string; code: string }> {
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 40) throw new Error('Squad names are 2 to 40 characters.');
  const rows = (await rpc('create_squad', { p_name: clean })) as Array<{ id: string; code: string }> | null;
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) throw new Error('Could not create the squad. Try again.');
  return { id: row.id, code: row.code };
}

export async function joinSquad(code: string): Promise<string> {
  const clean = code.trim();
  if (!clean) throw new Error('Enter the squad code.');
  return (await rpc('join_squad', { p_code: clean })) as string;
}

export async function leaveSquad(squadId: string, userId: string): Promise<void> {
  const { error } = await client().from('squad_members').delete().eq('squad_id', squadId).eq('user_id', userId);
  if (error) throw squadError(error.message);
}

export async function listMySquads(userId: string): Promise<Squad[]> {
  const { data, error } = await client().from('squads').select('id, name, code, owner, squad_members(count)').order('created_at');
  if (error) throw squadError(error.message);
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const count = (r.squad_members as Array<{ count?: unknown }> | undefined)?.[0]?.count;
    return {
      id: String(r.id),
      name: typeof r.name === 'string' ? r.name : 'Squad',
      code: typeof r.code === 'string' ? r.code : '',
      members: num(count),
      mine: r.owner === userId,
    };
  });
}

function mapBoard(data: unknown, withRank: boolean): BoardRow[] {
  return ((data ?? []) as Array<Record<string, unknown>>).map((r, i) => ({
    rank: withRank ? num(typeof r.rank === 'string' ? Number(r.rank) : r.rank) : i + 1,
    name: typeof r.display_name === 'string' && r.display_name ? r.display_name : 'Student',
    points: num(typeof r.points === 'string' ? Number(r.points) : r.points), // numeric arrives as a string
    solved: num(r.solved),
    unaided: num(r.unaided),
    isMe: r.is_me === true,
  }));
}

export async function squadLeaderboard(squadId: string): Promise<BoardRow[]> {
  return mapBoard(await rpc('squad_leaderboard', { p_squad: squadId }), false);
}

export async function globalLeaderboard(): Promise<BoardRow[]> {
  return mapBoard(await rpc('global_leaderboard'), true);
}

export async function getLeaderboardOptIn(userId: string): Promise<boolean> {
  const { data, error } = await client().from('profiles').select('leaderboard_opt_in').eq('id', userId).maybeSingle();
  if (error) throw squadError(error.message);
  return (data as { leaderboard_opt_in?: unknown } | null)?.leaderboard_opt_in === true;
}

export async function setLeaderboardOptIn(userId: string, optIn: boolean): Promise<void> {
  const { data, error } = await client().from('profiles').update({ leaderboard_opt_in: optIn }).eq('id', userId).select('id');
  if (error) throw squadError(error.message);
  if (!data || data.length === 0) throw new Error('Save your display name on the Profile page first.');
}

// ---------- Kalvium mentors ----------
// Display names and solve counts only (never email, code or problem titles). The database enforces
// access (is_kalvium() + squad ownership); this helper only decides whether to show the tab.

export const isKalviumEmail = (email: string | null | undefined): boolean => /@kalvium\.(community|com)$/i.test((email ?? '').trim());

export interface MentorSquad {
  id: string;
  name: string;
  code: string;
  members: number;
  solvesTotal: number;
  solves7d: number;
  unaidedShare: number; // 0 to 1
}

export interface MentorMember {
  userId: string;
  name: string;
  points: number;
  solved: number;
  unaided: number;
  solves7d: number;
  lastSolvedAt: Date | null;
  bySite: { dojo: number; leetcode: number; hackerrank: number };
}

const asNum = (x: unknown) => num(typeof x === 'string' ? Number(x) : x);

export async function mentorOverview(): Promise<MentorSquad[]> {
  const data = await rpc('mentor_overview');
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.squad_id),
    name: typeof r.squad_name === 'string' ? r.squad_name : 'Squad',
    code: typeof r.code === 'string' ? r.code : '',
    members: asNum(r.members),
    solvesTotal: asNum(r.solves_total),
    solves7d: asNum(r.solves_7d),
    unaidedShare: Math.min(1, Math.max(0, asNum(r.unaided_share))),
  }));
}

export async function mentorSquadMembers(squadId: string): Promise<MentorMember[]> {
  const data = await rpc('mentor_squad_members', { p_squad: squadId });
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const site = (r.by_site ?? {}) as Record<string, unknown>;
    return {
      userId: String(r.user_id),
      name: typeof r.display_name === 'string' && r.display_name ? r.display_name : 'Student',
      points: asNum(r.points),
      solved: asNum(r.solved),
      unaided: asNum(r.unaided),
      solves7d: asNum(r.solves_7d),
      lastSolvedAt: typeof r.last_solved_at === 'string' ? new Date(r.last_solved_at) : null,
      bySite: { dojo: asNum(site.dojo), leetcode: asNum(site.leetcode), hackerrank: asNum(site.hackerrank) },
    };
  });
}

export async function mentorRemoveMember(squadId: string, userId: string): Promise<void> {
  await rpc('mentor_remove_member', { p_squad: squadId, p_user: userId });
}

// ---------- Squad invite lists ----------
// Optional per squad (supabase/migrations/20261204_squad_invites.sql). Emails are stored only for that
// squad and shown only to its owner.

export interface Invite {
  email: string;
  joined: boolean;
}

export async function mentorSetInvites(squadId: string, emails: string[]): Promise<number> {
  return num(await rpc('mentor_set_invites', { p_squad: squadId, p_emails: emails }));
}

export async function mentorGetInvites(squadId: string): Promise<Invite[]> {
  const data = await rpc('mentor_get_invites', { p_squad: squadId });
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({ email: String(r.email ?? ''), joined: r.joined === true }));
}
