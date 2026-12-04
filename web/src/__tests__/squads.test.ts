import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpcCalls: Array<{ name: string; args?: unknown }> = [];
const tableCalls: unknown[] = [];
let rpcResult: { data: unknown; error: { message: string } | null } = { data: null, error: null };
let selectRows: unknown[] = [];
let updateRows: unknown[] = [{ id: 'u1' }];

const fake = {
  rpc: async (name: string, args?: unknown) => {
    rpcCalls.push({ name, args });
    return rpcResult;
  },
  from: (table: string) => ({
    select: () => ({
      order: async () => ({ data: selectRows, error: null }),
      eq: () => ({ maybeSingle: async () => ({ data: selectRows[0] ?? null, error: null }) }),
    }),
    delete: () => ({
      eq: (c1: string, v1: string) => ({
        eq: async (c2: string, v2: string) => {
          tableCalls.push({ table, op: 'delete', filter: [[c1, v1], [c2, v2]] });
          return { error: null };
        },
      }),
    }),
    update: (patch: unknown) => ({
      eq: (col: string, v: string) => ({
        select: async () => {
          tableCalls.push({ table, op: 'update', patch, filter: [col, v] });
          return { data: updateRows, error: null };
        },
      }),
    }),
  }),
};
vi.mock('../supabase', () => ({ supabase: fake }));

const api = await import('../api');
const { solvePoints } = await import('../lib/points');

beforeEach(() => {
  rpcCalls.length = 0;
  tableCalls.length = 0;
  rpcResult = { data: null, error: null };
  selectRows = [];
  updateRows = [{ id: 'u1' }];
});

describe('squad api', () => {
  it('createSquad calls create_squad with the trimmed name', async () => {
    rpcResult = { data: [{ id: 's1', code: 'ABC234' }], error: null };
    expect(await api.createSquad('  Night owls ')).toEqual({ id: 's1', code: 'ABC234' });
    expect(rpcCalls).toEqual([{ name: 'create_squad', args: { p_name: 'Night owls' } }]);
  });

  it('createSquad rejects a bad name before calling', async () => {
    await expect(api.createSquad('x')).rejects.toThrow('2 to 40');
    expect(rpcCalls).toHaveLength(0);
  });

  it('joinSquad sends the code and keeps the database message', async () => {
    rpcResult = { data: null, error: { message: 'Squad not found' } };
    await expect(api.joinSquad(' abc234 ')).rejects.toThrow('Squad not found');
    expect(rpcCalls).toEqual([{ name: 'join_squad', args: { p_code: 'abc234' } }]);
  });

  it('squadLeaderboard maps rows, numeric strings and ranks by position', async () => {
    rpcResult = {
      data: [
        { user_id: 'a', display_name: 'Asha', points: '7.5', solved: 3, unaided: 2, is_me: true },
        { user_id: 'b', display_name: null, points: 1, solved: 1, unaided: 0, is_me: false },
      ],
      error: null,
    };
    const rows = await api.squadLeaderboard('s1');
    expect(rpcCalls[0]).toEqual({ name: 'squad_leaderboard', args: { p_squad: 's1' } });
    expect(rows).toEqual([
      { rank: 1, name: 'Asha', points: 7.5, solved: 3, unaided: 2, isMe: true },
      { rank: 2, name: 'Student', points: 1, solved: 1, unaided: 0, isMe: false },
    ]);
  });

  it('globalLeaderboard uses the rank from the database', async () => {
    rpcResult = { data: [{ rank: '25', display_name: 'Me', points: 3, solved: 1, unaided: 1, is_me: true }], error: null };
    const rows = await api.globalLeaderboard();
    expect(rpcCalls[0].name).toBe('global_leaderboard');
    expect(rows[0].rank).toBe(25);
  });

  it('listMySquads maps member counts and ownership', async () => {
    selectRows = [{ id: 's1', name: 'Owls', code: 'ABC234', owner: 'u1', squad_members: [{ count: 4 }] }];
    expect(await api.listMySquads('u1')).toEqual([{ id: 's1', name: 'Owls', code: 'ABC234', members: 4, mine: true }]);
  });

  it('leaveSquad deletes only the own membership row', async () => {
    await api.leaveSquad('s1', 'u1');
    expect(tableCalls).toEqual([{ table: 'squad_members', op: 'delete', filter: [['squad_id', 's1'], ['user_id', 'u1']] }]);
  });

  it('opt-in is read and written on the own profile', async () => {
    selectRows = [{ leaderboard_opt_in: true }];
    expect(await api.getLeaderboardOptIn('u1')).toBe(true);
    await api.setLeaderboardOptIn('u1', false);
    expect(tableCalls).toEqual([{ table: 'profiles', op: 'update', patch: { leaderboard_opt_in: false }, filter: ['id', 'u1'] }]);
    updateRows = [];
    await expect(api.setLeaderboardOptIn('u1', true)).rejects.toThrow('Profile');
  });
});

describe('solvePoints', () => {
  it('matches the database rule', () => {
    expect(solvePoints(true, 3)).toBe(3);
    expect(solvePoints(false, 0)).toBe(3);
    expect(solvePoints(false, 1)).toBe(2);
    expect(solvePoints(false, 2)).toBe(1);
    expect(solvePoints(false, 3)).toBe(0.5);
    expect(solvePoints(false, 9)).toBe(0.5);
  });
});
