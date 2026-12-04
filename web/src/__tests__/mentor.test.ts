import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcCalls: Array<{ name: string; args?: unknown }> = [];
let rpcResult: { data: unknown; error: { message: string } | null } = { data: null, error: null };
vi.mock('../supabase', () => ({
  supabase: {
    rpc: async (name: string, args?: unknown) => {
      rpcCalls.push({ name, args });
      return rpcResult;
    },
  },
}));

const api = await import('../api');
const { isInactive, sortMembers, lastActive, parseEmails } = await import('../lib/mentor');

beforeEach(() => {
  rpcCalls.length = 0;
  rpcResult = { data: null, error: null };
});

describe('isKalviumEmail', () => {
  it.each([
    ['a@kalvium.community', true],
    ['a@kalvium.com', true],
    ['A@KALVIUM.COM', true],
    ['a@notkalvium.com', false],
    ['a@kalvium.com.evil.io', false],
    ['kalvium.com', false],
    ['', false],
  ])('%s -> %s', (email, ok) => expect(api.isKalviumEmail(email)).toBe(ok));
  it('handles missing email', () => expect(api.isKalviumEmail(undefined)).toBe(false));
});

describe('mentor rpc', () => {
  it('maps the overview', async () => {
    rpcResult = {
      data: [{ squad_id: 's1', squad_name: 'Batch 1', code: 'ABC234', members: 3, solves_total: '10', solves_7d: 4, unaided_share: '0.5' }],
      error: null,
    };
    expect(await api.mentorOverview()).toEqual([{ id: 's1', name: 'Batch 1', code: 'ABC234', members: 3, solvesTotal: 10, solves7d: 4, unaidedShare: 0.5 }]);
    expect(rpcCalls[0]).toEqual({ name: 'mentor_overview', args: undefined });
  });

  it('maps members', async () => {
    rpcResult = {
      data: [
        { user_id: 'u1', display_name: null, points: '7.5', solved: 3, unaided: 2, solves_7d: 1, last_solved_at: '2026-12-01T00:00:00Z', by_site: { dojo: 2, leetcode: 1 } },
        { user_id: 'u2', display_name: 'Asha', points: 0, solved: 0, unaided: 0, solves_7d: 0, last_solved_at: null, by_site: null },
      ],
      error: null,
    };
    const rows = await api.mentorSquadMembers('s1');
    expect(rpcCalls[0]).toEqual({ name: 'mentor_squad_members', args: { p_squad: 's1' } });
    expect(rows[0]).toMatchObject({ name: 'Student', points: 7.5, bySite: { dojo: 2, leetcode: 1, hackerrank: 0 } });
    expect(rows[0].lastSolvedAt).toBeInstanceOf(Date);
    expect(rows[1]).toMatchObject({ name: 'Asha', lastSolvedAt: null, bySite: { dojo: 0, leetcode: 0, hackerrank: 0 } });
  });

  it('removes a member', async () => {
    await api.mentorRemoveMember('s1', 'u2');
    expect(rpcCalls[0]).toEqual({ name: 'mentor_remove_member', args: { p_squad: 's1', p_user: 'u2' } });
  });

  it('shows the Kalvium-only create error readably', async () => {
    rpcResult = { data: null, error: { message: 'Only Kalvium accounts can create squads' } };
    await expect(api.createSquad('My squad')).rejects.toThrow('Only Kalvium accounts can create squads');
  });
});

describe('squad invites', () => {
  it('sets the list', async () => {
    rpcResult = { data: 2, error: null };
    expect(await api.mentorSetInvites('s1', ['a@x.com', 'b@x.com'])).toBe(2);
    expect(rpcCalls[0]).toEqual({ name: 'mentor_set_invites', args: { p_squad: 's1', p_emails: ['a@x.com', 'b@x.com'] } });
  });
  it('gets the list', async () => {
    rpcResult = { data: [{ email: 'a@x.com', joined: true }, { email: 'b@x.com', joined: null }], error: null };
    expect(await api.mentorGetInvites('s1')).toEqual([{ email: 'a@x.com', joined: true }, { email: 'b@x.com', joined: false }]);
    expect(rpcCalls[0]).toEqual({ name: 'mentor_get_invites', args: { p_squad: 's1' } });
  });
  it('parses emails', () => {
    expect(parseEmails(' A@X.com,b@x.com\nnope\n a@x.com ;c@y.in, @bad.com, d@e')).toEqual(['a@x.com', 'b@x.com', 'c@y.in']);
    expect(parseEmails('')).toEqual([]);
  });
  it('shows the invite-only error readably', async () => {
    rpcResult = { data: null, error: { message: 'This squad is invite-only. Ask your mentor to add your email.' } };
    await expect(api.joinSquad('ABC234')).rejects.toThrow('This squad is invite-only. Ask your mentor to add your email.');
    expect(rpcCalls[0]).toEqual({ name: 'join_squad', args: { p_code: 'ABC234' } });
  });
});

describe('mentor helpers', () => {
  const now = Date.parse('2026-12-10T00:00:00Z');
  it('flags inactive after 7 days or never', () => {
    expect(isInactive(null, now)).toBe(true);
    expect(isInactive(new Date('2026-12-02T00:00:00Z'), now)).toBe(true);
    expect(isInactive(new Date('2026-12-05T00:00:00Z'), now)).toBe(false);
  });
  it('sorts and describes', () => {
    const m = (name: string, points: number, solves7d: number, d: string | null) =>
      ({ userId: name, name, points, solved: 0, unaided: 0, solves7d, lastSolvedAt: d ? new Date(d) : null, bySite: { dojo: 0, leetcode: 0, hackerrank: 0 } });
    const rows = [m('a', 1, 5, '2026-12-01T00:00:00Z'), m('b', 9, 0, null), m('c', 5, 2, '2026-12-08T00:00:00Z')];
    expect(sortMembers(rows, 'points').map((r) => r.name)).toEqual(['b', 'c', 'a']);
    expect(sortMembers(rows, 'week').map((r) => r.name)).toEqual(['a', 'c', 'b']);
    expect(sortMembers(rows, 'last').map((r) => r.name)).toEqual(['c', 'a', 'b']);
    expect(lastActive(null, now)).toBe('never');
    expect(lastActive(new Date('2026-12-08T00:00:00Z'), now)).toBe('2 days ago');
  });
});
