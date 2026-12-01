import { describe, expect, it } from 'vitest';
import { isStage, stageChipText, STAGES } from '../shared/umpire';

describe('umpire', () => {
  it('has the six steps in order', () => {
    expect(STAGES.map((s) => s.letter).join('')).toBe('UMPIRE');
  });
  it('formats the chip text', () => {
    expect(stageChipText('match')).toBe('Step 2 of 6 · Match');
    expect(stageChipText('evaluate')).toBe('Step 6 of 6 · Evaluate');
  });
  it('validates stage names', () => {
    expect(isStage('review')).toBe(true);
    expect(isStage('brainstorm')).toBe(false);
    expect(isStage(undefined)).toBe(false);
  });
});
