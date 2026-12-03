import type { ChallengeMemory } from '../shared/memory';
import type { TestResult } from '../shared/messages';
import { skillFor } from '../shared/skill';

// "You fixed it yourself." Real numbers only. `resolveNote` is set only when a cold re-solve will come back.
export function WinCard({
  result,
  memory,
  resolveNote,
}: {
  result: TestResult;
  memory: ChallengeMemory;
  resolveNote: string;
}) {
  const hints = memory.hints.length;
  return (
    <div className="win" role="status">
      <div className="win-sparks" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="spark" style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <p className="win-score">
        {result.passed}/{result.total}
      </p>
      <p className="win-title">{hints === 0 ? 'Solved without a single hint.' : 'You fixed it yourself.'}</p>
      <div className="win-stats">
        <div className="win-stat" style={{ ['--d' as string]: '0ms' }}>
          <b>{hints}</b>
          <span>{hints === 1 ? 'hint used' : 'hints used'}</span>
        </div>
        <div className="win-stat" style={{ ['--d' as string]: '300ms' }}>
          <b>{memory.attempts.length}</b>
          <span>{memory.attempts.length === 1 ? 'run' : 'runs'}</span>
        </div>
        <div className="win-stat" style={{ ['--d' as string]: '600ms' }}>
          <b>0 lines</b>
          <span>code from coach</span>
        </div>
      </div>
      <p className="win-skill-label">YOU GOT BETTER AT</p>
      <p className="win-skill">{skillFor(memory)}</p>
      {resolveNote && <p className="win-note">{resolveNote}</p>}
    </div>
  );
}
