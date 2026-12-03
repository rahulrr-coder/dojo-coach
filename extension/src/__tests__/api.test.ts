import { describe, expect, it } from 'vitest';
import { buildRequest } from '../sidepanel/api';
import type { DojoSnapshot } from '../shared/messages';

function snapshot(over: Partial<DojoSnapshot> = {}): DojoSnapshot {
  return {
    build: 'x',
    url: 'x',
    challengeKey: 'abc',
    language: 'python',
    code: 'print(1)',
    updatedAt: 0,
    attempt: { edited: true, unlocked: true },
    openedHints: [],
    challenge: {
      id: 'abc',
      label: 'Challenge #4',
      title: 'Challenge #4: Square root.',
      statement: 'Find floor(sqrt(x)).',
      inputFormat: 'One integer',
      outputFormat: 'One integer',
      constraints: 'No sqrt',
      examples: 'Input: 8',
    },
    testResult: {
      passed: 1,
      total: 15,
      text: '',
      selectedCase: { hidden: false, input: '8', expectedOutput: '2', output: '4' },
    },
    ...over,
  };
}

describe('buildRequest', () => {
  it('folds input and output format into the statement', () => {
    const req = buildRequest(snapshot(), 'debug', 1);
    expect(req.challenge.statement).toContain('Find floor(sqrt(x)).');
    expect(req.challenge.statement).toContain('Input Format:\nOne integer');
    expect(req.challenge.statement).toContain('Output Format:\nOne integer');
  });

  it('sends a normal output as actual_output', () => {
    const req = buildRequest(snapshot(), 'debug', 1);
    expect(req.test_run).toMatchObject({ passed: 1, total: 15, actual_output: '4', error_text: '', expected_output: '2' });
  });

  it('sends an error output as error_text', () => {
    const snap = snapshot();
    snap.testResult!.selectedCase!.output = 'Traceback (most recent call last):\nValueError';
    const req = buildRequest(snap, 'debug', 1);
    expect(req.test_run.error_text).toContain('Traceback');
    expect(req.test_run.actual_output).toBe('');
  });

  it("sends Dojo's Compiler Message as error_text", () => {
    const snap = snapshot();
    snap.testResult!.selectedCase = {
      hidden: false,
      input: 'Programming is fun!',
      expectedOutput: 'You entered: Programming is fun!',
      output: '',
      compilerMessage: "Solution.java:8: error: ';' expected",
    };
    const req = buildRequest(snap, 'debug', 1);
    expect(req.test_run.error_text).toBe("Solution.java:8: error: ';' expected");
    expect(req.test_run.expected_output).toBe('You entered: Programming is fun!');
  });

  it('clamps the level to 1-3', () => {
    expect(buildRequest(snapshot(), 'start', 0).level).toBe(1);
    expect(buildRequest(snapshot(), 'start', 9).level).toBe(3);
    expect(buildRequest(snapshot(), 'start', 2).level).toBe(2);
  });

  it('passes the history summary, reply and opened hints', () => {
    const req = buildRequest(snapshot({ openedHints: ['a', 'b'] }), 'start', 1, '  hi  ', 'Attempts: 1/15.');
    expect(req.history_summary).toBe('Attempts: 1/15.');
    expect(req.student_reply).toBe('hi');
    expect(req.challenge.opened_hints).toEqual(['a', 'b']);
  });

  it('works without a test run or challenge', () => {
    const req = buildRequest(snapshot({ testResult: null, challenge: null }), 'start', 1);
    expect(req.test_run.total).toBe(0);
    expect(req.challenge.id).toBe('');
  });
});
