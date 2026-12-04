import { useEffect, useState } from 'react';
import type { ChallengeMemory } from '../shared/memory';
import type { TestResult } from '../shared/messages';
import { skillFor } from '../shared/skill';
import { formatDuration } from '../shared/solved';
import { prefersReducedMotion } from './useTypewriter';
import { doneOf, thinkingPath } from '../shared/ladder';
import { loadThread } from '../shared/thread';
import { CLOUD } from '../shared/auth';
import { markNudgeSeen, nudgeSeen } from '../shared/nudge';

const BURST = 18; // sparks in the burst behind the score
const COUNT_MS = 700;

// Counts 0 → target once, so the score lands with a beat. Instant under reduced motion.
function useCountUp(target: number): number {
  const [n, setN] = useState(prefersReducedMotion() ? target : 0);
  useEffect(() => {
    if (prefersReducedMotion()) return setN(target);
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / COUNT_MS);
      setN(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return n;
}

// "You solved it." Real numbers only. `resolveNote` is set only when a cold re-solve will come back.
export function WinCard({
  result,
  memory,
  resolveNote,
  challengeKey = '',
  signedIn = false,
  onSignIn,
}: {
  result: TestResult;
  memory: ChallengeMemory;
  resolveNote: string;
  challengeKey?: string; // to read the thinking ladder this student climbed (saved with the thread)
  signedIn?: boolean;
  onSignIn?: () => void; // opens the profile screen
}) {
  // Signed out with accounts on: offer sign-in once, on this win only.
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (!CLOUD || signedIn || !onSignIn) return;
    let live = true;
    void nudgeSeen().then((seen) => {
      if (!live || seen) return;
      setNudge(true);
      void markNudgeSeen();
    });
    return () => {
      live = false;
    };
  }, [signedIn, onSignIn]);
  const [path, setPath] = useState('');
  useEffect(() => {
    if (!challengeKey) return;
    let live = true;
    void loadThread(challengeKey).then((saved) => live && setPath(thinkingPath(doneOf(saved.thread))));
    return () => {
      live = false;
    };
  }, [challengeKey]);
  const hints = memory.hints.length;
  const score = useCountUp(result.passed);
  const took = memory.solvedAt ? formatDuration(memory.solvedAt - memory.firstSeen) : '';
  return (
    <div className="win" role="status">
      <div className="win-burst" aria-hidden="true">
        {Array.from({ length: BURST }, (_, i) => (
          <span key={i} className="burst" style={{ ['--a' as string]: `${(360 / BURST) * i}deg`, ['--i' as string]: i }} />
        ))}
      </div>
      <p className="win-badge">{hints === 0 ? 'SOLVED ON YOUR OWN' : 'SOLVED'}</p>
      <p className="win-score">
        {score}/{result.total}
      </p>
      <p className="win-title">
        {hints === 0 ? 'No hints. All you.' : `${hints} ${hints === 1 ? 'hint' : 'hints'}, and you wrote every line.`}
      </p>
      <div className="win-stats">
        <div className="win-stat" style={{ ['--d' as string]: '500ms' }}>
          <b>{memory.attempts.length}</b>
          <span>{memory.attempts.length === 1 ? 'run' : 'runs'}</span>
        </div>
        {took && (
          <div className="win-stat" style={{ ['--d' as string]: '650ms' }}>
            <b>{took}</b>
            <span>to solve</span>
          </div>
        )}
        <div className="win-stat" style={{ ['--d' as string]: '800ms' }}>
          <b>0 lines</b>
          <span>code from coach</span>
        </div>
      </div>
      {path && <p className="win-path">Thinking path: {path}</p>}
      <p className="win-skill-label">YOU GOT BETTER AT</p>
      <p className="win-skill">{skillFor(memory)}</p>
      {resolveNote && <p className="win-note">{resolveNote}</p>}
      {nudge && !signedIn ? (
        <button type="button" className="win-nudge" onClick={onSignIn}>
          Sign in to keep your progress on any computer
        </button>
      ) : (
        <p className="win-saved">{signedIn && CLOUD ? 'Synced to your account.' : 'Saved on this computer only.'}</p>
      )}
    </div>
  );
}
