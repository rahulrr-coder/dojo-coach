// The student's profile, kept in chrome.storage.local (`dc:profile`). Only this profile (display name,
// email, skill level) and per-platform solved counts may ever leave the browser (hard rule 3),
// and only through auth.ts once Supabase is connected. Never code, hints or replies.

import type { SkillLevel } from '../sidepanel/api';

export const SKILL_LEVELS: readonly SkillLevel[] = ['beginner', 'intermediate', 'advanced'];
export const isSkillLevel = (x: unknown): x is SkillLevel => typeof x === 'string' && (SKILL_LEVELS as readonly string[]).includes(x);

export const SKILL_LABELS: Record<SkillLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};
// The picker's one-line descriptions (shown on first open and in the profile).
export const SKILL_BLURBS: Record<SkillLevel, string> = {
  beginner: "I'm new to this. Explain terms and go slow.",
  intermediate: 'I know the basics. Nudge me.',
  advanced: 'Keep it short. Challenge me.',
};

export interface Profile {
  skillLevel: SkillLevel | null; // null until the student picks one on first open
  displayName: string;
  email: string;
}

export const DEFAULT_PROFILE: Profile = { skillLevel: null, displayName: '', email: '' };
export const PROFILE_KEY = 'dc:profile';

// Anything malformed (older build, manual edits) reads as the default for that field.
export function normaliseProfile(value: unknown): Profile {
  const v = (value ?? {}) as Partial<Record<keyof Profile, unknown>>;
  return {
    skillLevel: isSkillLevel(v.skillLevel) ? v.skillLevel : null,
    displayName: typeof v.displayName === 'string' ? v.displayName.slice(0, 60) : '',
    email: typeof v.email === 'string' ? v.email.slice(0, 120) : '',
  };
}

export async function loadProfile(): Promise<Profile> {
  const stored = await chrome.storage.local.get(PROFILE_KEY);
  return normaliseProfile(stored[PROFILE_KEY]);
}

// Read-modify-write, so two quick changes (e.g. name then skill) don't overwrite each other.
export async function saveProfile(patch: Partial<Profile>): Promise<Profile> {
  const next = normaliseProfile({ ...(await loadProfile()), ...patch });
  await chrome.storage.local.set({ [PROFILE_KEY]: next });
  return next;
}

// First letter for the round profile button; '?' is never shown: the caller falls back to a glyph.
export function initialOf(p: Pick<Profile, 'displayName' | 'email'>): string {
  const source = p.displayName.trim() || p.email.trim();
  return source ? source[0].toUpperCase() : '';
}
