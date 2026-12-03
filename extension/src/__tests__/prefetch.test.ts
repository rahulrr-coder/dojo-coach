import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPrefetch, prefetch, prefetchKey, takePrefetched } from '../shared/prefetch';
import type { CoachResponse } from '../sidepanel/api';

const reply = { message: 'hi' } as CoachResponse;

describe('prefetch', () => {
  beforeEach(clearPrefetch);
  it('requests once per failure and hands the reply over once', async () => {
    const run = vi.fn(async () => reply);
    const key = prefetchKey('c1', '3/15|boom');
    prefetch(key, run);
    prefetch(key, run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(await takePrefetched(key)).toBe(reply);
    expect(takePrefetched(key)).toBeUndefined();
  });
  it('forgets a failed prefetch so the click asks again', async () => {
    const key = prefetchKey('c1', 'x');
    prefetch(key, () => Promise.reject(new Error('down')));
    await new Promise((r) => setTimeout(r, 0));
    expect(takePrefetched(key)).toBeUndefined();
  });
  it('keeps a bounded number of entries', () => {
    for (let i = 0; i < 20; i++) prefetch(`k${i}`, async () => reply);
    expect(takePrefetched('k0')).toBeUndefined();
    expect(takePrefetched('k19')).toBeDefined();
  });
});
