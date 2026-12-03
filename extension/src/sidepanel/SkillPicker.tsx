import { SKILL_BLURBS, SKILL_LABELS, SKILL_LEVELS } from '../shared/profile';
import type { SkillLevel } from './api';

// First open: how comfortable is the student with DSA? One click saves and continues.
// It changes how the coach talks, never what it gives away.
export function SkillPicker({ onPick }: { onPick: (level: SkillLevel) => void }) {
  return (
    <section className="coach skill-picker">
      <div className="intro">
        <p className="intro-title">How comfortable are you with DSA?</p>
        <p className="intro-sub">I'll talk to you at your level. You can change this any time in your profile.</p>
      </div>
      <div className="skill-cards">
        {SKILL_LEVELS.map((level) => (
          <button key={level} type="button" className="skill-card" onClick={() => onPick(level)}>
            <strong>{SKILL_LABELS[level]}</strong>
            <span>{SKILL_BLURBS[level]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
