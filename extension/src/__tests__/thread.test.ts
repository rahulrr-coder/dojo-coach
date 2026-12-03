import { describe, expect, it } from 'vitest';
import { fromSaved, MAX_ENTRIES, threadKey, toSaved, type Entry } from '../shared/thread';

const coach = (n: number): Entry => ({
  kind: 'coach',
  level: 1,
  mode: 'start',
  reply: { category: 'approach', evidence: 'likely', message: `hint ${n}`, question: 'q?', level: 1, stage: 'understand' },
});

describe('saved coach thread', () => {
  it('round-trips the thread, entries and draft', () => {
    const entries: Entry[] = [coach(1), { kind: 'student', text: "I'll try every number" }, coach(2)];
    const saved = toSaved({ endpoint: '/coach', mode: 'start', level: 2 }, entries, 'half-typed', 5);
    const back = fromSaved(JSON.parse(JSON.stringify(saved)));
    expect(back.thread).toEqual({ endpoint: '/coach', mode: 'start', level: 2 });
    expect(back.entries).toEqual(entries);
    expect(back.draft).toBe('half-typed');
    expect(back.savedAt).toBe(5);
  });

  it('keeps only the newest entries', () => {
    const many = Array.from({ length: MAX_ENTRIES + 10 }, (_, i) => coach(i));
    const saved = toSaved(null, many, '');
    expect(saved.entries).toHaveLength(MAX_ENTRIES);
    expect(saved.entries[0]).toEqual(coach(10));
  });

  it('reads missing or malformed data as an empty conversation', () => {
    for (const bad of [undefined, null, 'x', { entries: 'nope', thread: { level: 'two' } }]) {
      expect(fromSaved(bad)).toEqual({ thread: null, entries: [], draft: '', savedAt: 0 });
    }
  });

  it('uses a per-challenge key', () => {
    expect(threadKey('b7d7e17c')).toBe('dc:thread:b7d7e17c');
  });
});
