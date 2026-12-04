import { beforeEach, describe, expect, it, vi } from 'vitest';

// These tests cover the local stub: a build without Supabase keys (a dev .env may have them).
vi.mock('../shared/supabase', () => ({ supabase: null }));
import {
  DEFAULT_PROFILE,
  initialOf,
  isSkillLevel,
  loadProfile,
  normaliseProfile,
  PROFILE_KEY,
  saveProfile,
  SKILL_BLURBS,
  SKILL_LABELS,
  SKILL_LEVELS,
} from '../shared/profile';
import { getSession, onAuthChange, SESSION_KEY, signIn, signOut, syncProfile, syncSolved, toSyncable, toSyncableProfile } from '../shared/auth';
import { countSolved, loadSolvedRecords, solvedCounts, solvedRecord, solvedRecordsFrom, type SolvedRecord } from '../shared/solved';
import { emptyMemory, withHint, withTestRun } from '../shared/memory';
import { siteFromKey } from '../shared/site';
import { buildRequest } from '../sidepanel/api';
import type { DojoSnapshot } from '../shared/messages';

// A tiny in-memory chrome.storage.local, with onChanged, enough for these modules.
function fakeChrome() {
  const data: Record<string, unknown> = {};
  const listeners: Array<(c: Record<string, chrome.storage.StorageChange>, area: string) => void> = [];
  const fire = (changes: Record<string, chrome.storage.StorageChange>) => listeners.forEach((l) => l(changes, 'local'));
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      local: {
        get: async (k: string | null) => (k === null ? { ...data } : k in data ? { [k]: structuredClone(data[k]) } : {}),
        set: async (o: Record<string, unknown>) => {
          const ch: Record<string, chrome.storage.StorageChange> = {};
          for (const [k, v] of Object.entries(o)) {
            ch[k] = { oldValue: data[k], newValue: v };
            data[k] = structuredClone(v);
          }
          fire(ch);
        },
        remove: async (k: string) => {
          const ch = { [k]: { oldValue: data[k], newValue: undefined } };
          delete data[k];
          fire(ch);
        },
      },
      onChanged: {
        addListener: (l: (typeof listeners)[number]) => listeners.push(l),
        removeListener: (l: (typeof listeners)[number]) => listeners.splice(listeners.indexOf(l), 1),
      },
    },
  };
  return data;
}

let data: Record<string, unknown>;
beforeEach(() => {
  data = fakeChrome();
});

describe('profile defaults', () => {
  it('starts with no skill level, so the picker shows on first open', () => {
    expect(DEFAULT_PROFILE).toEqual({ skillLevel: null, displayName: '', email: '' });
  });

  it('reads a missing or malformed profile as the default for each field', async () => {
    expect(await loadProfile()).toEqual(DEFAULT_PROFILE);
    for (const bad of [null, 'x', 5, { skillLevel: 'expert', displayName: 7, email: {} }]) {
      expect(normaliseProfile(bad)).toEqual(DEFAULT_PROFILE);
    }
  });

  it('saves a patch without losing the other fields, and keeps a valid level', async () => {
    await saveProfile({ displayName: 'Asha' });
    const p = await saveProfile({ skillLevel: 'beginner' });
    expect(p).toEqual({ skillLevel: 'beginner', displayName: 'Asha', email: '' });
    expect(data[PROFILE_KEY]).toEqual(p);
  });

  it('has three levels with the picker copy', () => {
    expect(SKILL_LEVELS).toEqual(['beginner', 'intermediate', 'advanced']);
    expect(isSkillLevel('advanced')).toBe(true);
    expect(isSkillLevel('pro')).toBe(false);
    expect(SKILL_LABELS.beginner).toBe('Beginner');
    expect(SKILL_BLURBS.advanced).toBe('Keep it short. Challenge me.');
  });

  it('first letter for the round button', () => {
    expect(initialOf({ displayName: ' asha', email: '' })).toBe('A');
    expect(initialOf({ displayName: '', email: 'z@x.io' })).toBe('Z');
    expect(initialOf({ displayName: '', email: '' })).toBe('');
  });
});

describe('the skill level is sent to the backend', () => {
  it('buildRequest carries the saved level', () => {
    const snap = { challenge: null, code: '', language: 'python', testResult: null, openedHints: [] } as unknown as DojoSnapshot;
    expect(buildRequest(snap, 'start', 1, '', '', { skillLevel: 'advanced' }).skill_level).toBe('advanced');
  });
});

describe('auth stub', () => {
  it('signs in with a local session, and out again, keeping local data', async () => {
    expect(await getSession()).toBeNull();
    await saveProfile({ skillLevel: 'beginner' });
    const s = await signIn(' Asha@Example.com ', '', ' Asha ');
    expect(s).toEqual({ userId: 'local:asha@example.com', email: 'Asha@Example.com', displayName: 'Asha' });
    expect(await getSession()).toEqual(s);
    await signOut();
    expect(await getSession()).toBeNull();
    expect((await loadProfile()).skillLevel).toBe('beginner'); // signing out keeps the profile
  });

  it('rejects an email that cannot be one', async () => {
    await expect(signIn('nope', '', 'A')).rejects.toThrow('valid email');
    expect(data[SESSION_KEY]).toBeUndefined();
  });

  it('tells listeners when the session changes, until they unsubscribe', async () => {
    const seen: Array<string | null> = [];
    const off = onAuthChange((s) => seen.push(s?.email ?? null));
    await signIn('a@b.co', '', '');
    await signOut();
    off();
    await signIn('c@d.co', '', '');
    expect(seen).toEqual(['a@b.co', null]);
  });

  it('sync stubs do nothing and do not throw', async () => {
    await expect(syncProfile(DEFAULT_PROFILE)).resolves.toBeUndefined();
    await expect(syncSolved([])).resolves.toBeUndefined();
  });
});

describe('hard rule 3: only the profile and reduced solve records can be synced', () => {
  const record = (over: Partial<SolvedRecord> = {}): SolvedRecord => ({
    site: 'leetcode', id: 'leetcode:two-sum', title: 'Two Sum', language: 'python', solvedAt: 5, runs: 3, hintsUsed: 2, maxLevel: 2, timeToSolveMs: 99, unaided: false, ...over,
  });

  it('toSyncable keeps only the problem, site, time, language and how much help it took', () => {
    const [out] = toSyncable([record({ ...({ code: 'print(1)', replies: ['x'], hints: ['h'] } as object) })]);
    expect(Object.keys(out).sort()).toEqual(['hintsUsed', 'language', 'maxLevel', 'problemId', 'runs', 'site', 'solvedAt', 'timeToSolveMs', 'title', 'unaided']);
    expect(JSON.stringify(out)).not.toMatch(/print|replies|hints"/);
  });

  it('toSyncableProfile keeps only name, email and skill level', () => {
    const out = toSyncableProfile({ skillLevel: 'beginner', displayName: 'A', email: 'a@b.co', ...({ code: 'x' } as object) } as never);
    expect(Object.keys(out).sort()).toEqual(['displayName', 'email', 'skillLevel']);
  });
});

describe('solved counts per platform', () => {
  it('reads site from the record, else from the key prefix, else dojo', () => {
    expect(siteFromKey('leetcode:two-sum')).toBe('leetcode');
    expect(siteFromKey('hackerrank:simple-array-sum')).toBe('hackerrank');
    expect(siteFromKey('b7d7e17c')).toBe('dojo');
    expect(siteFromKey('codeforces:1A')).toBe('dojo');
  });

  it('a new solve record is tagged with its site', () => {
    let m = emptyMemory({ id: 'leetcode:two-sum', title: 'Two Sum', language: 'python' }, 0);
    m = withTestRun(m, 3, 3, '', 100);
    m = withHint(m, { mode: 'start', level: 1, category: 'approach', message: 'm' }, 50);
    expect(solvedRecord(m)!.site).toBe('leetcode');
  });

  it('solvedCounts reads every dc:solved:* key, including old records with no site', async () => {
    data['dc:solved:abc123'] = { id: 'abc123', title: 'Old Dojo', solvedAt: 1 }; // pre-v3: no site
    data['dc:solved:dojo:def'] = { site: 'dojo', id: 'dojo:def', title: 'D', solvedAt: 2 };
    data['dc:solved:leetcode:two-sum'] = { site: 'leetcode', id: 'leetcode:two-sum', title: 'T', solvedAt: 3 };
    data['dc:solved:leetcode:valid-parens'] = { id: 'leetcode:valid-parens', title: 'V', solvedAt: 4 }; // site from key
    data['dc:solved:hackerrank:solve-me'] = { site: 'hackerrank', id: 'hackerrank:solve-me', title: 'S', solvedAt: 5 };
    data['dc:challenge:abc123'] = { id: 'abc123' }; // not a solved record
    data['dc:profile'] = { skillLevel: 'beginner' };
    expect(await solvedCounts()).toEqual({ dojo: 2, leetcode: 2, hackerrank: 1 });
    expect((await loadSolvedRecords()).map((r) => r.site)).toEqual(['dojo', 'dojo', 'leetcode', 'leetcode', 'hackerrank']);
  });

  it('counts nothing as zeros', () => {
    expect(countSolved([])).toEqual({ dojo: 0, leetcode: 0, hackerrank: 0 });
    expect(solvedRecordsFrom({})).toEqual([]);
  });
});
