import { describe, expect, it } from 'vitest';
import { fromSaved, isEdited, isUnlocked, normalizeCode, observe, STARTER_DELAY_MS, type AttemptState } from '../shared/attempt';

const STARTER = 'def f(arr):\n    # Your code here\n    return 0\n';
const OWN = 'def f(arr):\n    return arr.index(max(arr))\n';

// Feeds observations one second apart, like the page being watched.
function watch(steps: Array<{ code?: string | null; running?: boolean; score?: string }>, from?: AttemptState) {
  let state = from ?? fromSaved(undefined);
  let now = (state.firstSeen ?? 0) + 10_000;
  let code: string | null = STARTER;
  for (const step of steps) {
    if (step.code !== undefined) code = step.code;
    state = observe(state, { code, language: 'python', running: !!step.running, score: step.score ?? '', now });
    now += STARTER_DELAY_MS;
  }
  return state;
}

describe('try-it-first gate', () => {
  it('stays locked on the starter code, even after running it', () => {
    const s = watch([{}, {}, { running: true }, { score: '0/15' }]);
    expect(s.unlocked).toBe(false);
    expect(s.runs).toBe(1);
  });

  it('stays locked when own code was written but never run', () => {
    const s = watch([{}, {}, { code: OWN }]);
    expect(isEdited(s, OWN, 'python')).toBe(true);
    expect(s.unlocked).toBe(false);
  });

  it('unlocks when own code is run, including a re-run with the same score', () => {
    const s = watch([{}, {}, { running: true }, { score: '0/15' }, { score: '0/15', code: OWN }, { running: true }, { score: '0/15' }]);
    expect(s.unlocked).toBe(true);
    expect(s.runs).toBe(2);
  });

  it('unlocks on a first result even if the running banner was missed', () => {
    expect(watch([{}, {}, { code: OWN }, { score: '3/15' }]).unlocked).toBe(true);
  });

  it('does not count an old result left on the page after an edit', () => {
    const s = watch([{}, {}, { score: '0/15' }, { score: '0/15', code: OWN }, {}, { score: '0/15' }]);
    expect(s.unlocked).toBe(false);
  });

  it('does not count a result already there when watching starts', () => {
    const saved = fromSaved({ starter: normalizeCode(STARTER, 'python') });
    expect(watch([{ code: OWN, score: '2/15' }, { score: '2/15' }], saved).unlocked).toBe(false);
  });

  it('judges the code that was run, not what was typed during the run', () => {
    expect(watch([{}, {}, { running: true }, { code: OWN, running: true }, { score: '0/15' }]).unlocked).toBe(false);
  });

  it('stays unlocked after a reload', () => {
    expect(fromSaved({ starter: 'x', unlocked: true }).unlocked).toBe(true);
  });

  it('ignores comments and spacing', () => {
    expect(normalizeCode(`${STARTER}# my idea\n\n`, 'python')).toBe(normalizeCode(STARTER, 'python'));
    expect(normalizeCode('int a; // note\n/* more */', 'java')).toBe(normalizeCode('int  a;', 'java'));
    expect(normalizeCode('a // 2', 'python')).not.toBe(normalizeCode('a // 3', 'python'));
  });

  it('never takes an empty editor as the starter', () => {
    const s = watch([{ code: '' }, { code: '' }, { code: '' }, { code: STARTER }, { code: STARTER }]);
    expect(s.starter).toBe(normalizeCode(STARTER, 'python'));
  });

  it('waits for the editor to settle before taking the starter', () => {
    const s = watch([{ code: 'old problem code' }, { code: STARTER }]);
    expect(s.starter).toBeNull();
    expect(watch([{}, {}], s).starter).toBe(normalizeCode(STARTER, 'python'));
  });

  it('a boilerplate run right after loading does not unlock', () => {
    const s = watch([{ code: '' }, { code: STARTER }, { running: true }, { score: '0/15' }]);
    expect(s.unlocked).toBe(false);
  });

  it('locks again when the code is reset to the starter', () => {
    const saved = fromSaved({ starter: normalizeCode(STARTER, 'python'), unlocked: true });
    expect(isUnlocked(saved, OWN, 'python')).toBe(true);
    expect(isUnlocked(saved, STARTER, 'python')).toBe(false);
  });
});
