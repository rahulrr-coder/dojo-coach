import { useEffect, useRef, useState } from 'react';
import type { DojoSnapshot } from '../shared/messages';
import type { ChallengeMemory } from '../shared/memory';
import {
  applyRun,
  DEFAULT_DEMO_MODE,
  DEMO_KEY,
  isDue,
  loadAllResolves,
  loadDemoMode,
  newRecord,
  RESOLVE_PREFIX,
  saveDemoMode,
  saveResolve,
  shouldSchedule,
  type ResolveRecord,
} from '../shared/resolve';

const TICK_MS = 5000; // so a challenge becoming due shows up while the panel is open

export interface ResolveState {
  now: number;
  demo: boolean;
  setDemo: (on: boolean) => void;
  dueOthers: ResolveRecord[]; // due challenges other than the open one
  current: ResolveRecord | undefined; // record for the open challenge
  locked: boolean; // coaching is locked on the open challenge
}

export function useResolve(snapshot: DojoSnapshot | null, memory: ChallengeMemory | null): ResolveState {
  const [records, setRecords] = useState<Record<string, ResolveRecord>>({});
  const [loaded, setLoaded] = useState(false);
  const [demo, setDemoState] = useState(DEFAULT_DEMO_MODE);
  const [now, setNow] = useState(Date.now());
  const scheduled = useRef(new Set<string>());
  const watch = useRef<{ id: string; baseline: string; armed: boolean } | null>(null);

  // Load everything once, then follow storage changes.
  useEffect(() => {
    void Promise.all([loadAllResolves(), loadDemoMode()]).then(([all, d]) => {
      setRecords(all);
      setDemoState(d);
      setLoaded(true);
    });
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      for (const [key, change] of Object.entries(changes)) {
        if (key === DEMO_KEY) setDemoState(typeof change.newValue === 'boolean' ? change.newValue : DEFAULT_DEMO_MODE);
        if (key.startsWith(RESOLVE_PREFIX)) {
          const id = key.slice(RESOLVE_PREFIX.length);
          setRecords((r) => {
            const next = { ...r };
            if (change.newValue) next[id] = change.newValue as ResolveRecord;
            else delete next[id];
            return next;
          });
        }
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      chrome.storage.onChanged.removeListener(onChanged);
      window.clearInterval(timer);
    };
  }, []);

  const id = snapshot?.challenge?.id ?? '';
  const current = id ? records[id] : undefined;
  const active = !!current && isDue(current, now);

  // A solved challenge that needed level 2 or 3 help comes back later.
  useEffect(() => {
    if (!loaded || !memory || memory.id !== id || scheduled.current.has(id)) return;
    if (!shouldSchedule(memory, records[id])) return;
    scheduled.current.add(id);
    void saveResolve(newRecord(memory, demo));
  }, [loaded, memory, id, records, demo]);

  // While a re-solve is due, the next test run settles it. A result already on the
  // page when the lock starts is ignored until it changes or the page clears it.
  const result = snapshot?.testResult ?? null;
  const sig = result ? `${result.passed}/${result.total}` : '';
  useEffect(() => {
    if (!active || !current) {
      watch.current = null;
      return;
    }
    if (!watch.current || watch.current.id !== id) watch.current = { id, baseline: sig, armed: !sig };
    const w = watch.current;
    if (!sig) {
      w.armed = true;
      return;
    }
    if (w.armed || sig !== w.baseline) {
      w.armed = false;
      w.baseline = sig;
      void saveResolve(applyRun(current, !!result && result.passed === result.total, Date.now(), demo));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, id, sig]);

  const dueOthers = Object.values(records)
    .filter((r) => r.id !== id && isDue(r, now))
    .sort((a, b) => a.dueAt - b.dueAt);

  return {
    now,
    demo,
    setDemo: (on) => void saveDemoMode(on),
    dueOthers,
    current,
    locked: active,
  };
}
