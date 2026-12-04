import type { MentorMember } from '../api';

export type SortKey = 'points' | 'week' | 'last';

const DAY = 86_400_000;

// Quiet marker: nothing solved in the last 7 days (or ever).
export const isInactive = (lastSolvedAt: Date | null, now = Date.now()): boolean =>
  !lastSolvedAt || now - lastSolvedAt.getTime() > 7 * DAY;

export function sortMembers(rows: MentorMember[], key: SortKey): MentorMember[] {
  const last = (m: MentorMember) => m.lastSolvedAt?.getTime() ?? 0;
  const by = { points: (m: MentorMember) => m.points, week: (m: MentorMember) => m.solves7d, last }[key];
  return [...rows].sort((a, b) => by(b) - by(a) || b.points - a.points || a.name.localeCompare(b.name));
}

export function lastActive(d: Date | null, now = Date.now()): string {
  if (!d) return 'never';
  const days = Math.floor((now - d.getTime()) / DAY);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

// One email per line or comma-separated: trimmed, lowercased, de-duplicated, invalid ones dropped.
export function parseEmails(text: string): string[] {
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  return [...new Set(text.split(/[\n,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => ok.test(e)))];
}
