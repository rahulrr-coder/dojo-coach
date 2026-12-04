import { describe, expect, it } from 'vitest';
import {
  advance,
  doneOf,
  isPhase,
  nextPhase,
  PHASE_BUTTONS,
  PHASE_LABELS,
  PHASE_PLACEHOLDERS,
  PHASE_TOASTS,
  PHASES,
  phaseOf,
  shouldAdvance,
  stepState,
  thinkingPath,
} from '../shared/ladder';
import { nextFor } from '../shared/nextStep';
import { fromSaved, toSaved, type Thread } from '../shared/thread';
import { buildRequest, type CoachResponse } from '../sidepanel/api';
import { buildHistorySummary, emptyMemory, withHint } from '../shared/memory';
import type { DojoSnapshot } from '../shared/messages';

const start = (over: Partial<Thread> = {}): Thread => ({ endpoint: '/coach', mode: 'start', level: 1, ...over });

describe('ladder basics', () => {
  it('has the five phases in order, with copy for each', () => {
    expect(PHASES).toEqual(['understand', 'brute_force', 'optimise', 'plan', 'build']);
    for (const p of PHASES) {
      expect(PHASE_LABELS[p]).toBeTruthy();
      expect(PHASE_BUTTONS[p]).toBeTruthy();
      expect(PHASE_PLACEHOLDERS[p]).toBeTruthy();
    }
    expect(PHASE_BUTTONS.understand).toBe('Help me understand');
    expect(PHASE_PLACEHOLDERS.plan).toBe('List the steps');
  });

  it('nextPhase walks the ladder and ends at build', () => {
    expect(nextPhase('understand')).toBe('brute_force');
    expect(nextPhase('plan')).toBe('build');
    expect(nextPhase('build')).toBeNull();
  });

  it('has a fixed toast for every phase that can be completed', () => {
    expect(PHASE_TOASTS.understand).toContain("You've got the problem");
    expect(PHASE_TOASTS.brute_force).toContain('A correct slow answer is a real answer');
    expect(Object.keys(PHASE_TOASTS)).toEqual(['understand', 'brute_force', 'optimise', 'plan']);
  });

  it('isPhase rejects anything else', () => {
    expect(isPhase('optimise')).toBe(true);
    expect(isPhase('warmup')).toBe(false);
    expect(isPhase(undefined)).toBe(false);
  });
});

describe('nextFor inside a phase (start mode)', () => {
  it('a bigger hint stays in the same phase and goes one level deeper', () => {
    const t = start({ phase: 'brute_force', done: ['understand'], level: 1 });
    const deeper = nextFor(t, 'start')!;
    expect(deeper).toMatchObject({ phase: 'brute_force', done: ['understand'], level: 2 });
    expect(nextFor(deeper, 'start')!.level).toBe(3);
  });

  it('never jumps to the next phase, even at the last level: the button hides instead', () => {
    expect(nextFor(start({ phase: 'brute_force', level: 3 }), 'start')).toBeNull();
  });

  it('"Get a hint" with no thread starts at understand, level 1', () => {
    expect(nextFor(null, 'start')).toEqual({ endpoint: '/coach', mode: 'start', level: 1 });
    expect(phaseOf(nextFor(null, 'start'))).toBe('understand');
  });

  it('keeps the ladder when a debug thread takes over and when start comes back', () => {
    const t = start({ phase: 'optimise', done: ['understand', 'brute_force'], level: 2 });
    const debug = nextFor(t, 'debug', 'f1')!;
    expect(debug).toMatchObject({ mode: 'debug', level: 1, failure: 'f1', phase: 'optimise', done: ['understand', 'brute_force'] });
    const back = nextFor(debug, 'start')!;
    expect(back).toMatchObject({ mode: 'start', level: 1, phase: 'optimise', done: ['understand', 'brute_force'] });
  });
});

describe('advancing', () => {
  const reply = (over: Partial<CoachResponse> = {}): CoachResponse => ({
    category: 'approach',
    evidence: 'likely',
    message: 'm',
    question: 'q',
    level: 1,
    ...over,
  });

  it('advances only when the reply says phase_done', () => {
    const t = start({ phase: 'understand', level: 2 });
    expect(shouldAdvance(t, reply())).toBe(false);
    expect(shouldAdvance(t, reply({ phase_done: false }))).toBe(false);
    expect(shouldAdvance(t, reply({ phase_done: true }))).toBe(true);
  });

  it('opens the next phase with nothing shown yet (level 0), so a bigger hint is its level 1', () => {
    const next = advance(start({ phase: 'understand', level: 2 }));
    expect(next).toMatchObject({ phase: 'brute_force', done: ['understand'], level: 0 });
    expect(nextFor(next, 'start')!.level).toBe(1);
    expect(nextFor(next, 'start')!.phase).toBe('brute_force');
  });

  it('collects the completed phases in order and does not duplicate', () => {
    let t = start({ phase: 'understand' });
    for (let i = 0; i < 3; i++) t = advance(t);
    expect(t).toMatchObject({ phase: 'plan', done: ['understand', 'brute_force', 'optimise'] });
    expect(advance({ ...t, phase: 'brute_force' }).done).toEqual(['understand', 'brute_force', 'optimise']);
  });

  it('never advances out of build or in debug mode', () => {
    const build = start({ phase: 'build' });
    expect(shouldAdvance(build, reply({ phase_done: true }))).toBe(false);
    expect(advance(build)).toBe(build);
    const debug: Thread = { endpoint: '/diagnose', mode: 'debug', level: 1, failure: 'f', phase: 'understand' };
    expect(shouldAdvance(debug, reply({ phase_done: true }))).toBe(false);
    expect(advance(debug)).toBe(debug);
  });

  it('step states: done, current, later', () => {
    expect(stepState('understand', 'brute_force', ['understand'])).toBe('done');
    expect(stepState('brute_force', 'brute_force', ['understand'])).toBe('current');
    expect(stepState('plan', 'brute_force', ['understand'])).toBe('later');
  });

  it('thinkingPath lists what was completed, for the win screen', () => {
    expect(thinkingPath([])).toBe('');
    expect(thinkingPath(['understand', 'brute_force'])).toBe('Understand ✓ · Brute force ✓');
    expect(thinkingPath(['plan', 'understand'])).toBe('Understand ✓ · Plan ✓'); // always in ladder order
  });
});

describe('saved threads', () => {
  it('an old thread without a phase reads as understand with nothing done', () => {
    const old = fromSaved({ thread: { endpoint: '/coach', mode: 'start', level: 2 }, entries: [], draft: '', savedAt: 1 });
    expect(old.thread).toEqual({ endpoint: '/coach', mode: 'start', level: 2 });
    expect(phaseOf(old.thread)).toBe('understand');
    expect(doneOf(old.thread)).toEqual([]);
  });

  it('round-trips the ladder with the thread', () => {
    const t = start({ phase: 'plan', done: ['understand', 'brute_force', 'optimise'], level: 0 });
    const back = fromSaved(JSON.parse(JSON.stringify(toSaved(t, [], '', 1))));
    expect(back.thread).toEqual(t);
  });

  it('drops invalid ladder fields instead of trusting them', () => {
    const back = fromSaved({ thread: { endpoint: '/coach', mode: 'start', level: 1, phase: 'warmup', done: ['understand', 'x'] } });
    expect(back.thread!.phase).toBeUndefined();
    expect(back.thread!.done).toEqual(['understand']);
  });
});

const snap = (over: Partial<DojoSnapshot> = {}): DojoSnapshot =>
  ({
    build: 'x',
    url: 'x',
    challengeKey: 'abc',
    language: 'python',
    code: '',
    updatedAt: 0,
    attempt: { edited: true, unlocked: true },
    openedHints: [],
    challenge: { id: 'abc', label: 'Challenge #1', title: 'Challenge #1: t', statement: 's', inputFormat: '', outputFormat: '', constraints: '', examples: '' },
    testResult: null,
    ...over,
  }) as DojoSnapshot;

describe('buildRequest v3 fields', () => {
  it('sends site, phase and skill_level, with safe defaults', () => {
    const req = buildRequest(snap(), 'start', 1);
    expect(req).toMatchObject({ site: 'dojo', phase: 'understand', skill_level: 'intermediate' });
  });

  it('sends the thread phase and the saved skill level', () => {
    const req = buildRequest(snap({ site: 'leetcode' }), 'start', 2, '', '', { phase: 'optimise', skillLevel: 'beginner' });
    expect(req).toMatchObject({ site: 'leetcode', phase: 'optimise', skill_level: 'beginner', level: 2 });
  });

  it('sends the phase in debug mode too, and clamps level 0 (a just-opened phase) up to 1', () => {
    const req = buildRequest(snap(), 'debug', 1, '', '', { phase: 'brute_force' });
    expect(req.phase).toBe('brute_force');
    expect(buildRequest(snap(), 'start', 0, 'my idea').level).toBe(1);
  });
});

describe('history summary names the phase', () => {
  it('includes the phase in start-mode hint lines so hints do not repeat across phases', () => {
    let m = emptyMemory({ id: 'a', title: 't', language: 'python' });
    m = withHint(m, { mode: 'start', level: 2, category: 'approach', stage: 'match', phase: 'brute_force', message: 'try every pair' });
    expect(buildHistorySummary(m)).toContain('brute_force L2 match: "try every pair"');
  });

  it('leaves hints without a phase (old or debug) exactly as before', () => {
    let m = emptyMemory({ id: 'a', title: 't', language: 'python' });
    m = withHint(m, { mode: 'start', level: 1, category: 'approach', stage: 'match', message: 'notice' });
    m = withHint(m, { mode: 'debug', level: 1, category: 'logic', stage: 'review', phase: 'plan', message: 'off by one' });
    const s = buildHistorySummary(m);
    expect(s).toContain('L1 match: "notice"');
    expect(s).toContain('L1 review (logic): "off by one"');
    expect(s).not.toContain('plan L1');
  });
});
