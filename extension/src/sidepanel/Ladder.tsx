import { MAX_LEVEL } from './api';
import { PHASES, PHASE_LABELS, stepState, type Phase } from '../shared/ladder';

// The thinking ladder: five labelled steps (done = filled with a check, current = gold with a soft
// pulse, later = faint) and, under it, a tiny marker for the depth (hint level 1-3) inside the phase.
export function Ladder({
  phase,
  done,
  level,
  popped,
  toast,
  skill,
  onSkill,
}: {
  phase: Phase;
  done: Phase[];
  level: number;
  popped: Phase | null; // the segment that was just completed (pop animation)
  toast: string; // fixed one-line copy shown for ~2.5 s after a phase is completed
  skill?: string; // the student's skill level label ("Beginner"); opens the profile when clicked
  onSkill?: () => void;
}) {
  const depth = Math.min(Math.max(level, 0), MAX_LEVEL);
  return (
    <div className="ladder-wrap">
      <ol className="ladder" aria-label="Thinking steps">
        {PHASES.map((p) => {
          const state = stepState(p, phase, done);
          return (
            <li
              key={p}
              className={`rung ${state}${popped === p ? ' pop' : ''}`}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="rung-bar" aria-hidden="true" />
              <span className="rung-label">
                {state === 'done' && <span className="rung-check" aria-hidden="true">✓</span>}
                {PHASE_LABELS[p]}
                {state === 'done' && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="depth-row">
        <div className="depth" role="img" aria-label={`Depth ${depth} of ${MAX_LEVEL} in ${PHASE_LABELS[phase]}`} title="How deep the hints have gone in this step">
          {Array.from({ length: MAX_LEVEL }, (_, i) => (
            <span key={i} className={i < depth ? 'depth-dot on' : 'depth-dot'} />
          ))}
        </div>
        {skill && (
          <button type="button" className="skill-chip" onClick={onSkill} title="Change in your profile">
            {skill}
          </button>
        )}
      </div>
      {toast && (
        <p className="toast" role="status">
          {toast}
        </p>
      )}
    </div>
  );
}
