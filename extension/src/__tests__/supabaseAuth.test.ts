import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SolvedRecord } from '../shared/solved';
import { solvedStats } from '../shared/solved';

// A fake Supabase client: records every upsert/select so the tests can check what would leave the browser.
const calls: Array<{ table: string; op: string; rows?: unknown; opts?: unknown }> = [];
let session: { user: { id: string; email: string; user_metadata: Record<string, unknown> } } | null = null;
let authError: { message: string } | null = null;
let selectRows: unknown[] = [];

const fake = {
  auth: {
    getSession: async () => ({ data: { session } }),
    signInWithPassword: async () => (authError ? { data: { session: null }, error: authError } : { data: { session }, error: null }),
    signUp: async () =>
      authError ? { data: { session: null, user: null }, error: authError } : { data: { session, user: { identities: [{}] } }, error: null },
    signOut: async () => ({ error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
  },
  from: (table: string) => ({
    upsert: async (rows: unknown, opts?: unknown) => {
      calls.push({ table, op: 'upsert', rows, opts });
      return { error: null };
    },
    select: (cols: string) => {
      calls.push({ table, op: `select ${cols}` });
      const result = { data: selectRows, error: null };
      return Object.assign(Promise.resolve(result), { eq: () => ({ maybeSingle: async () => ({ data: selectRows[0] ?? null, error: null }) }) });
    },
  }),
};
vi.mock('../shared/supabase', () => ({ supabase: fake }));

const auth = await import('../shared/auth');

const record = (over: Partial<SolvedRecord> = {}): SolvedRecord => ({
  site: 'leetcode', id: 'leetcode:two-sum', title: 'Two Sum', language: 'python', solvedAt: Date.UTC(2026, 11, 4, 3, 0, 0),
  runs: 3, hintsUsed: 2, maxLevel: 2, timeToSolveMs: 90000, unaided: false, ...over,
});

beforeEach(() => {
  calls.length = 0;
  authError = null;
  selectRows = [];
  session = { user: { id: 'u1', email: 'asha@example.com', user_metadata: { display_name: 'Asha' } } };
});

describe('auth with Supabase', () => {
  it('signs in with a password and maps the user to a Session', async () => {
    expect(auth.CLOUD).toBe(true);
    expect(await auth.signIn('asha@example.com', 'secret1', '')).toEqual({ userId: 'u1', email: 'asha@example.com', displayName: 'Asha' });
  });

  it('turns Supabase errors into short readable messages', async () => {
    authError = { message: 'Invalid login credentials' };
    await expect(auth.signIn('asha@example.com', 'bad', '')).rejects.toThrow('Wrong email or password.');
    expect(auth.friendlyAuthError('User already registered')).toBe('That email already has an account.');
    expect(auth.friendlyAuthError('Password should be at least 6 characters.')).toBe('Password must be at least 6 characters.');
    await expect(auth.signUp('asha@example.com', '123', 'A')).rejects.toThrow('at least 6');
  });

  it('syncSolved upserts only the allowed fields, with an ISO date and the conflict key', async () => {
    const leaky = record({ ...({ code: 'print(1)', replies: ['x'], hintTexts: ['h'] } as object) });
    await auth.syncSolved([leaky]);
    const up = calls.find((c) => c.table === 'solved' && c.op === 'upsert')!;
    expect(up.opts).toEqual({ onConflict: 'user_id,site,problem_id' });
    const [row] = up.rows as Array<Record<string, unknown>>;
    expect(Object.keys(row).sort()).toEqual(
      ['hints_used', 'language', 'max_level', 'problem_id', 'runs', 'site', 'solved_at', 'time_to_solve_ms', 'title', 'unaided', 'user_id'],
    );
    expect(row.solved_at).toBe('2026-12-04T03:00:00.000Z');
    expect(row).toMatchObject({ user_id: 'u1', language: 'python', hints_used: 2, max_level: 2, unaided: false });
    expect(JSON.stringify(up.rows)).not.toMatch(/print|replies|hintTexts/);
  });

  it('syncProfile sends only name and skill level for the signed-in user', async () => {
    await auth.syncProfile({ skillLevel: 'advanced', displayName: 'Asha', email: 'asha@example.com', ...({ code: 'x' } as object) } as never);
    const up = calls.find((c) => c.table === 'profiles')!;
    const row = up.rows as Record<string, unknown>;
    expect(Object.keys(row).sort()).toEqual(['display_name', 'id', 'skill_level', 'updated_at']);
    expect(row).toMatchObject({ id: 'u1', skill_level: 'advanced', display_name: 'Asha' });
  });

  it('does nothing when signed out', async () => {
    session = null;
    await auth.syncSolved([record()]);
    expect(calls).toEqual([]);
    expect(await auth.loadRemoteSolved()).toEqual([]);
  });

  it('loads remote solves and the remote profile', async () => {
    selectRows = [{ site: 'dojo', problem_id: 'dojo:abc', language: 'java', hints_used: 0, unaided: true }];
    expect(await auth.loadRemoteSolved()).toEqual([{ site: 'dojo', problemId: 'dojo:abc', language: 'java', hintsUsed: 0, unaided: true }]);
    selectRows = [{ display_name: 'Asha', skill_level: 'beginner' }];
    expect(await auth.loadRemoteProfile()).toEqual({ displayName: 'Asha', skillLevel: 'beginner' });
  });
});

describe('solvedStats: this device + the account', () => {
  it('counts each problem once per site and summarises per language', () => {
    const local = [record(), record({ site: 'dojo', id: 'dojo:x', language: 'java', hintsUsed: 0, unaided: true })];
    const remote = [
      { site: 'leetcode' as const, problemId: 'leetcode:two-sum', language: 'python', hintsUsed: 9, unaided: false }, // same as local: local wins
      { site: 'hackerrank' as const, problemId: 'hackerrank:pairs', language: 'python', hintsUsed: 1, unaided: false },
    ];
    const s = solvedStats(local, remote);
    expect(s.counts).toEqual({ dojo: 1, leetcode: 1, hackerrank: 1 });
    expect(s.languages).toEqual([
      { language: 'python', solved: 2, unaided: 0, hints: 3 },
      { language: 'java', solved: 1, unaided: 1, hints: 0 },
    ]);
  });
});
