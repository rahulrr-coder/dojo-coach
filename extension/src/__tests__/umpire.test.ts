import { describe, expect, it } from 'vitest';
import { isStage, STAGES } from '../shared/umpire';

describe('umpire', () => {
  it('has the six steps in order', () => {
    expect(STAGES.map((s) => s.letter).join('')).toBe('UMPIRE');
  });
  it('validates stage names', () => {
    expect(isStage('review')).toBe(true);
    expect(isStage('brainstorm')).toBe(false);
    expect(isStage(undefined)).toBe(false);
  });
});
