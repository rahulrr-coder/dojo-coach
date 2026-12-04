import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake Supabase client (pattern from extension/src/__tests__/supabaseAuth.test.ts): records every
// call so the tests can check exactly what would leave the browser.
const calls: Array<{ table: string; op: string; rows?: unknown; filter?: unknown }> = [];
let authError: { message: string } | null = null;
let signUpUser: { identities: unknown[] } | null = { identities: [{}] };
let selectRows: unknown[] = [];
const session = { user: { id: 'u1', email: 'asha@example.com', user_metadata: {} } };

const fake = {
  auth: {
    signInWithPassword: async () => (authError ? { data: { session: null }, error: authError } : { data: { session }, error: null }),
    signUp: async () =>
      authError
        ? { data: { session: null, user: null }, error: authError }
        : { data: { session: signUpUser?.identities.length ? session : null, user: signUpUser }, error: null },
    signOut: async () => ({ error: null }),
  },
  from: (table: string) => ({
    upsert: async (rows: unknown) => {
      calls.push({ table, op: 'upsert', rows });
      return { error: null };
    },
    select: (cols: string) => {
      calls.push({ table, op: `select ${cols}` });
      return {
        order: async () => ({ data: selectRows, error: null }),
        eq: () => ({ maybeSingle: async () => ({ data: selectRows[0] ?? null, error: null }) }),
      };
    },
    delete: () => ({
      eq: async (col: string, value: string) => {
        calls.push({ table, op: 'delete', filter: [col, value] });
        return { error: null };
      },
    }),
  }),
};
vi.mock('../supabase', () => ({ supabase: fake }));

const api = await import('../api');

beforeEach(() => {
  calls.length = 0;
  authError = null;
  signUpUser = { identities: [{}] };
  selectRows = [];
});

describe('auth', () => {
  it('maps a wrong password to "Wrong email or password."', async () => {
    authError = { message: 'Invalid login credentials' };
    await expect(api.signIn('asha@example.com', 'secret1')).rejects.toThrow('Wrong email or password.');
  });

  it('rejects a short password before calling Supabase', async () => {
    await expect(api.signIn('asha@example.com', '123')).rejects.toThrow('Password must be at least 6 characters.');
  });

  it('treats a sign-up answered with no identities as an existing account', async () => {
    signUpUser = { identities: [] };
    await expect(api.signUp('asha@example.com', 'secret1', 'Asha')).rejects.toThrow('That email already has an account.');
  });

  it('signs up and returns the session', async () => {
    expect(await api.signUp('asha@example.com', 'secret1', 'Asha')).toBe(session);
  });
});

describe('profile', () => {
  it('upserts exactly id, display_name, skill_level and updated_at', async () => {
    await api.saveProfile('u1', { displayName: '  Asha  ', skillLevel: 'advanced', ...({ code: 'print(1)' } as object) });
    const up = calls.find((c) => c.table === 'profiles' && c.op === 'upsert')!;
    const row = up.rows as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(['display_name', 'id', 'skill_level', 'updated_at']);
    expect(row).toMatchObject({ id: 'u1', display_name: 'Asha', skill_level: 'advanced' });
    expect(typeof row.updated_at).toBe('string');
  });

  it('validates the display name and skill level first', async () => {
    await expect(api.saveProfile('u1', { displayName: '   ', skillLevel: null })).rejects.toThrow('display name');
    await expect(api.saveProfile('u1', { displayName: 'x'.repeat(61), skillLevel: null })).rejects.toThrow('60');
    await expect(api.saveProfile('u1', { displayName: 'Asha', skillLevel: 'expert' as never })).rejects.toThrow('skill level');
    expect(calls.filter((c) => c.op === 'upsert')).toHaveLength(0);
  });

  it('reads a missing profiles row as null', async () => {
    expect(await api.loadProfile('u1')).toBeNull();
    selectRows = [{ display_name: 'Asha', skill_level: 'beginner' }];
    expect(await api.loadProfile('u1')).toEqual({ displayName: 'Asha', skillLevel: 'beginner' });
  });
});

describe('solved', () => {
  it('maps rows to camelCase and fills nulls', async () => {
    selectRows = [
      {
        site: 'leetcode', problem_id: 'leetcode:two-sum', title: 'Two Sum', solved_at: '2026-12-04T03:00:00.000Z', language: null,
        hints_used: null, max_level: null, unaided: null, runs: null, time_to_solve_ms: null,
      },
      {
        site: 'dojo', problem_id: 'dojo:abc', title: 'Pairs', solved_at: '2026-12-03T03:00:00.000Z', language: 'python',
        hints_used: 2, max_level: 3, unaided: false, runs: 4, time_to_solve_ms: '90000',
      },
    ];
    const rows = await api.loadSolved();
    expect(rows[0]).toEqual({
      site: 'leetcode', problemId: 'leetcode:two-sum', title: 'Two Sum', solvedAt: new Date('2026-12-04T03:00:00.000Z'),
      language: '', hintsUsed: 0, maxLevel: 0, unaided: false, runs: 0, timeToSolveMs: 0,
    });
    expect(rows[1]).toMatchObject({ language: 'python', hintsUsed: 2, maxLevel: 3, runs: 4, timeToSolveMs: 90000 });
  });

  it('deletes solved rows, then the profile row', async () => {
    await api.deleteMyProgress('u1');
    expect(calls.filter((c) => c.op === 'delete')).toEqual([
      { table: 'solved', op: 'delete', filter: ['user_id', 'u1'] },
      { table: 'profiles', op: 'delete', filter: ['id', 'u1'] },
    ]);
  });
});
