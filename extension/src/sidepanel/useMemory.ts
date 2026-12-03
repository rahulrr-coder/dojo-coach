import { useEffect, useState } from 'react';
import type { DojoSnapshot } from '../shared/messages';
import { loadMemory, memoryKey, recordTestRun, type ChallengeMemory } from '../shared/memory';

// Keeps the open challenge's memory in React state, records each new test run,
// and follows changes made elsewhere (e.g. a hint saved by the coach).
export function useChallengeMemory(snapshot: DojoSnapshot | null): ChallengeMemory | null {
  const [memory, setMemory] = useState<ChallengeMemory | null>(null);
  const id = snapshot?.challenge?.id ?? '';

  useEffect(() => {
    setMemory(null);
    if (!id) return;
    let live = true;
    void loadMemory(id).then((m) => live && setMemory(m));
    const key = memoryKey(id);
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[key]) setMemory((changes[key].newValue as ChallengeMemory) ?? null);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      live = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [id]);

  const passed = snapshot?.testResult?.passed;
  const total = snapshot?.testResult?.total;
  const checks = !!snapshot?.testResult?.checksFailed;
  useEffect(() => {
    // Only a changed passed/total produces a new attempt (see withTestRun).
    if (snapshot && id && passed !== undefined) void recordTestRun(snapshot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, passed, total, checks]);

  return memory;
}
