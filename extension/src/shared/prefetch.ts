// V8: the level-1 diagnosis for a fresh failing run is requested in the background,
// once per failure, and kept here until the student asks "Why did it fail?".
// In memory only (hard rule 3); nothing is stored or shown before the student asks.

import type { CoachResponse } from '../sidepanel/api';

const MAX_KEPT = 8;
const cache = new Map<string, Promise<CoachResponse>>();

export const prefetchKey = (challengeId: string, failure: string) => `${challengeId}|${failure}`;

// Starts `run` unless this failure already has a request in flight or done.
export function prefetch(key: string, run: () => Promise<CoachResponse>): void {
  if (cache.has(key)) return;
  const p = run();
  p.catch(() => cache.delete(key)); // a failed prefetch is simply forgotten
  cache.set(key, p);
  while (cache.size > MAX_KEPT) cache.delete(cache.keys().next().value as string);
}

// Hands over the prefetched reply (once) so the next ask for the same failure calls the model again.
export function takePrefetched(key: string): Promise<CoachResponse> | undefined {
  const p = cache.get(key);
  cache.delete(key);
  return p;
}

export function clearPrefetch(): void {
  cache.clear();
}
