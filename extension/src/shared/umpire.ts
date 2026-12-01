// UMPIRE: the problem-solving method every hint follows. Each hint teaches one step.

export type Stage = 'understand' | 'match' | 'plan' | 'implement' | 'review' | 'evaluate';

export interface StageInfo {
  key: Stage;
  letter: string;
  label: string;
  tip: string;
}

export const STAGES: StageInfo[] = [
  { key: 'understand', letter: 'U', label: 'Understand', tip: 'Understand the problem: inputs, outputs, edge cases and constraints.' },
  { key: 'match', letter: 'M', label: 'Match', tip: 'Match a known pattern: what kind of problem this is and which technique fits.' },
  { key: 'plan', letter: 'P', label: 'Plan', tip: 'Plan the steps of your solution in words, before writing code.' },
  { key: 'implement', letter: 'I', label: 'Implement', tip: 'Implement: turn your plan into code, one step at a time.' },
  { key: 'review', letter: 'R', label: 'Review', tip: 'Review: trace your code against a failing case to find where it goes wrong.' },
  { key: 'evaluate', letter: 'E', label: 'Evaluate', tip: 'Evaluate: check your time and space complexity against what the problem needs.' },
];

export function isStage(value: unknown): value is Stage {
  return typeof value === 'string' && STAGES.some((s) => s.key === value);
}

export function stageInfo(stage: Stage): StageInfo & { number: number } {
  const index = STAGES.findIndex((s) => s.key === stage);
  return { ...STAGES[index], number: index + 1 };
}

// "Step 2 of 6 · Match"
export function stageChipText(stage: Stage): string {
  const info = stageInfo(stage);
  return `Step ${info.number} of ${STAGES.length} · ${info.label}`;
}
