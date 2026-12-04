import { isFailing } from '../shared/skill';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { failureSignature, isStale, nextFor } from '../shared/nextStep';
import {
  advance,
  ALREADY_TOAST,
  doneOf,
  LAST_HINT_NOTE,
  PHASE_BUTTONS,
  PHASE_LABELS,
  PHASE_PLACEHOLDERS,
  PHASE_TOASTS,
  phaseOf,
  shouldAdvance,
  type Phase,
} from '../shared/ladder';
import { Ladder } from './Ladder';
import { SKILL_LABELS } from '../shared/profile';
import type { DojoSnapshot } from '../shared/messages';
import {
  buildRequest,
  callCoach,
  CoachError,
  MAX_LEVEL,
  type Category,
  type CoachResponse,
  type Mode,
  type SkillLevel,
} from './api';
import { prefetch, prefetchKey, takePrefetched } from '../shared/prefetch';
import { thinkingSteps } from '../shared/thinking';
import { ThinkingLog } from './ThinkingLog';
import { useTypewriter } from './useTypewriter';
import { introCopy } from '../shared/introCopy';
import { TeachFooter } from './TeachFooter';
import { loadThread, saveThread, toSaved, type Entry, type Thread } from '../shared/thread';
import { buildHistorySummary, recordHint, recordReply, refOf, type ChallengeMemory } from '../shared/memory';

const MIN_CACHED_THINK_MS = 600; // a cached answer still shows a short thinking log
const TOAST_MS = 2500; // how long the phase-complete line stays

const CATEGORY_LABELS: Record<Category, string> = {
  approach: 'Hint',
  syntax: 'Syntax error',
  runtime: 'Runtime error',
  logic: 'Logic',
  edge_case: 'Edge case',
  efficiency: 'Efficiency',
  constraint_violation: 'Constraint broken',
  unknown: 'Need more evidence',
};

export function Coach({
  snapshot,
  memory,
  locked = false,
  onBusy,
  onYourTurn,
  prefetchOk = true,
  skillLevel,
  onOpenProfile,
}: {
  snapshot: DojoSnapshot;
  memory: ChallengeMemory | null;
  locked?: boolean;
  onBusy?: (busy: boolean) => void;
  onYourTurn?: () => void;
  prefetchOk?: boolean; // false while the overlay is closed: no background requests then
  skillLevel?: SkillLevel; // v3: picked on first open (profile)
  onOpenProfile?: () => void;
}) {
  const skill: SkillLevel = skillLevel ?? 'intermediate';
  const [thread, setThread] = useState<Thread | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // The facts shown while waiting, and how long the wait took (set when the reply lands).
  const [thinking, setThinking] = useState<{ id: number; steps: string[]; done: boolean; seconds: number } | null>(null);
  // Only the newest reply types itself out; restored threads render instantly.
  const [typingReply, setTypingReply] = useState<CoachResponse | null>(null);
  // Ladder: a one-line toast when a phase is completed, and the phase that just popped.
  const [toast, setToast] = useState('');
  const [popped, setPopped] = useState<Phase | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  // The challenge whose saved conversation is loaded; nothing is saved until then,
  // so an empty state never overwrites a stored conversation.
  const [loadedFor, setLoadedFor] = useState('');
  const challengeId = snapshot.challengeKey;

  // The code as it was when the current test result appeared. If the student edits
  // after that, the result is stale: we ask them to re-run instead of diagnosing old code.
  const failure = failureSignature(snapshot);
  const runCode = useRef<{ sig: string; code: string | null }>({ sig: '', code: null });
  if (runCode.current.sig !== failure) runCode.current = { sig: failure, code: snapshot.code };
  if (runCode.current.code === null && snapshot.code !== null) runCode.current.code = snapshot.code;

  // Each challenge has its own conversation: restore it from local storage.
  useEffect(() => {
    setThread(null);
    setEntries([]);
    setDraft('');
    setError('');
    setThinking(null);
    setTypingReply(null);
    setToast('');
    setPopped(null);
    setLoadedFor('');
    if (!challengeId) return;
    let live = true;
    void loadThread(challengeId).then((saved) => {
      if (!live) return;
      setThread(saved.thread);
      setEntries(saved.entries);
      setDraft(saved.draft);
      setLoadedFor(challengeId);
    });
    return () => {
      live = false;
    };
  }, [challengeId]);

  // Save after every change, so switching tabs or sites or closing the panel loses nothing.
  useEffect(() => {
    if (!challengeId || loadedFor !== challengeId) return;
    void saveThread(challengeId, toSaved(thread, entries, draft));
  }, [challengeId, loadedFor, thread, entries, draft]);

  useEffect(() => {
    onBusy?.(loading);
  }, [loading, onBusy]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length, loading]);

  async function ask(next: Thread, studentReply = '') {
    setLoading(true);
    setError('');
    const startedAt = Date.now();
    // A fresh id per request, so the log animates again instead of reusing the last one's collapsed state.
    setThinking({ id: startedAt, steps: thinkingSteps(snapshot, next.mode, memory), done: false, seconds: 0 });
    if (studentReply) {
      setEntries((e) => [...e, { kind: 'student', text: studentReply.trim() }]);
      setDraft(''); // the message is now in the thread; the box is free again
    }
    try {
      // Uses the latest snapshot, so the coach sees the current code and test result.
      // The summary covers earlier hints and replies, so this hint builds on them.
      const summary = buildHistorySummary(memory);
      // V8: a level-1 diagnosis for this failure may already be on its way or done.
      const cached =
        !studentReply && next.mode === 'debug' && next.level === 1 ? takePrefetched(prefetchKey(challengeId, failure)) : undefined;
      const live = () =>
        callCoach(
          next.endpoint,
          buildRequest(snapshot, next.mode, next.level, studentReply, summary, { phase: phaseOf(next), skillLevel: skill }),
        );
      const res = cached
        ? await Promise.all([cached.catch(live), new Promise((r) => window.setTimeout(r, MIN_CACHED_THINK_MS))]).then(([r]) => r)
        : await live();
      const ref = refOf(snapshot);
      if (ref) {
        void recordHint(ref, {
          mode: next.mode,
          level: next.level,
          category: res.category,
          stage: res.stage,
          phase: next.mode === 'start' ? phaseOf(next) : undefined,
          message: res.message,
        });
        if (studentReply.trim()) void recordReply(ref, studentReply.trim());
      }
      // Only a reply that comes back with phase_done opens the next phase; nothing else moves the ladder.
      const moves = shouldAdvance(next, res);
      setThread(moves ? advance(next) : next);
      if (moves) celebrate(phaseOf(next), !studentReply.trim());
      setThinking((t) => (t ? { ...t, done: true, seconds: (Date.now() - startedAt) / 1000 } : t));
      setTypingReply(res);
      setEntries((e) => [
        ...e,
        { kind: 'coach', reply: res, level: next.level, mode: next.mode, ...(next.mode === 'start' ? { phase: phaseOf(next) } : {}) },
      ]);
    } catch (err) {
      setThinking(null);
      if (studentReply) {
        // Not sent: take the bubble back out and put the text back in the box.
        setEntries((e) => (e[e.length - 1]?.kind === 'student' ? e.slice(0, -1) : e));
        setDraft(studentReply);
      }
      setError(err instanceof CoachError ? err.message : `Unexpected error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  // A phase was completed: pop its segment and show fixed copy (not the model's) for a moment.
  // With no student reply the code itself already showed the phase, so say that instead.
  function celebrate(done: Phase, noReply: boolean) {
    setPopped(done);
    setToast(noReply ? ALREADY_TOAST : done === 'build' ? '' : PHASE_TOASTS[done]);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast('');
      setPopped(null);
    }, TOAST_MS);
  }
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // A new request continues the same conversation, so earlier hints stay visible.
  function start(next: Thread) {
    void ask(next);
  }

  const hasChallenge = !!snapshot.challenge;
  const result = snapshot.testResult;
  const failing = isFailing(result);
  const stale = failing && isStale(runCode.current.code, snapshot.code);
  const freshFailure = failing && !stale;

  // Which conversation is live right now. A new test result starts a new debug thread.
  const inDebug = thread?.mode === 'debug' && thread.failure === failure;
  const inStart = thread?.mode === 'start';
  const live = !stale && (inDebug || inStart);

  // One main action at a time: explain a fresh failure, otherwise offer a hint.
  const primary: Thread | null = locked || !hasChallenge || (stale && entries.length > 0)
    ? null
    : freshFailure && !inDebug
      ? nextFor(thread, 'debug', failure)
      : !inStart && !(freshFailure && inDebug)
        ? nextFor(thread, 'start')
        : null;
  const secondary: Thread | null =
    primary?.mode === 'debug' && !inStart && !locked ? nextFor(thread, 'start') : null;
  // "Bigger hint" goes one level deeper in the live conversation.
  const deeper: Thread | null = live && thread ? nextFor(thread, thread.mode, failure) : null;

  // Show only the latest exchange; everything before folds behind one toggle.
  const lastCoach = entries.reduce((last, e, i) => (e.kind === 'coach' ? i : last), -1);
  const cut = lastCoach > 0 && entries[lastCoach - 1]?.kind === 'student' ? lastCoach - 1 : Math.max(lastCoach, 0);
  const earlier = entries.slice(0, cut);
  // A bigger hint opens only after the student has answered the coach in their own words at least once
  // in this exchange, so hints are earned, not clicked through.
  const engaged = lastCoach > 0 && entries[lastCoach - 1]?.kind === 'student';
  const recent = entries.slice(cut);

  const shownCase = result?.selectedCase && !result.selectedCase.hidden ? result.selectedCase : null;
  const failingCase =
    freshFailure && shownCase && (shownCase.compilerMessage || shownCase.output.trim() !== shownCase.expectedOutput.trim())
      ? shownCase
      : null;

  const intro = introCopy(snapshot, freshFailure);
  // Support starts only after the student has run their own code (a cold re-solve lock comes first).
  const tryFirst = !locked && hasChallenge && !snapshot.attempt?.unlocked;
  // V8: when a fresh failing run lands, fetch the level-1 diagnosis quietly (once per failure),
  // never while a cold re-solve locks the coach or while the overlay is closed.
  useEffect(() => {
    if (!freshFailure || locked || tryFirst || !prefetchOk || !hasChallenge || inDebug || !challengeId) return;
    prefetch(prefetchKey(challengeId, failure), () =>
      callCoach('/diagnose', buildRequest(snapshot, 'debug', 1, '', buildHistorySummary(memory), { phase: phaseOf(thread), skillLevel: skill })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeId, failure, freshFailure, locked, tryFirst, prefetchOk, hasChallenge, inDebug]);

  // Keys are absolute entry indexes, so a card keeps its typewriter state while the list grows.
  const rows: ReactNode[] = recent.map((entry, i) => {
    const key = `e${cut + i}`;
    return entry.kind === 'coach' ? (
      <ReplyCard
        key={key}
        reply={entry.reply}
        mode={entry.mode}
        level={entry.level}
        phase={entry.phase}
        typing={entry.reply === typingReply}
        footer={
          live && thread && i === recent.length - 1 && entry.mode === thread.mode ? (
            <>
              <button type="button" className="primary fix-it" onClick={() => onYourTurn?.()}>
                I'll fix it myself
              </button>
              {deeper && !engaged ? (
                <span className="last-hint">Answer the question above in your own words first. Then I can go deeper.</span>
              ) : deeper ? (
                <button type="button" className="deeper" disabled={loading} onClick={() => void ask(deeper)}>
                  Still stuck? Bigger hint
                </button>
              ) : (
                <span className="last-hint">{thread.mode === 'start' ? LAST_HINT_NOTE : 'That was the last hint. Your move.'}</span>
              )}
            </>
          ) : null
        }
      />
    ) : (
      <p key={key} className="bubble">{entry.text}</p>
    );
  });
  if (thinking) {
    // While waiting the log sits last; once the reply lands it stays just above that reply.
    const at = thinking.done ? rows.length - 1 : rows.length;
    rows.splice(Math.max(at, 0), 0, <ThinkingLog key={`think${thinking.id}`} steps={thinking.steps} done={thinking.done} seconds={thinking.seconds} />);
  }


  if (tryFirst) {
    const edited = !!snapshot.attempt?.edited;
    return (
      <section className="coach">
        <div className="intro">
          <p className="intro-title">Give it a try first.</p>
          <p className="intro-sub">
            {snapshot.site === 'hackerrank'
              ? "Write your code and run it. HackerRank doesn't let extensions see your code, so I'll coach from the problem and the test results."
              : "Write your own code and run the tests. If you're still stuck, I'm here."}
          </p>
        </div>
        <ul className="try-steps">
          {snapshot.site === 'hackerrank' ? (
            <li>Run your code</li>
          ) : (
            <>
              <li className={edited ? 'done' : undefined}>Write your own code</li>
              <li>Run Tests</li>
            </>
          )}
        </ul>
        <TeachFooter snapshot={snapshot} memory={memory} locked resetKey={challengeId} />
      </section>
    );
  }

  // The ladder shows in start mode, i.e. whenever the live conversation isn't a failure diagnosis.
  const showLadder = hasChallenge && !locked && !inDebug;
  return (
    <section className="coach">
      {showLadder && (
        <Ladder
          phase={phaseOf(thread)}
          done={doneOf(thread)}
          level={thread?.mode === 'start' ? thread.level : 0}
          popped={popped}
          toast={toast}
          skill={SKILL_LABELS[skill]}
          onSkill={onOpenProfile}
        />
      )}
      {entries.length === 0 && !loading && !locked && (
        <div className="intro">
          {intro.label && <p className="intro-label">{intro.label}</p>}
          <p className="intro-title">{intro.title}</p>
          <p className="intro-sub">{intro.sub}</p>
        </div>
      )}

      {stale && !locked && <p className="notice">You changed your code. Run the tests on Dojo to see if it works.</p>}
      {locked && <p className="locked">Cold re-solve: try it on your own first. Run the tests when you're ready.</p>}

      {failingCase && entries.length === 0 && !loading && <FailingCase testCase={failingCase} />}

      {(primary || secondary) && !loading && (
        <div className="actions">
          {primary && (
            <button type="button" className="primary" disabled={loading} onClick={() => start(primary)}>
              {primary.mode === 'debug' ? 'Why did it fail?' : PHASE_BUTTONS[phaseOf(thread)]}
            </button>
          )}
          {secondary && (
            <button type="button" className="link" disabled={loading} onClick={() => start(secondary)}>
              or get a hint on the approach
            </button>
          )}
        </div>
      )}

      {earlier.length > 0 && (
        <details className="earlier">
          <summary>
            {(() => {
              const n = earlier.filter((e) => e.kind === 'coach').length;
              return `${n} earlier ${n === 1 ? 'hint' : 'hints'}`;
            })()}
          </summary>
          {earlier.map((entry, i) =>
            entry.kind === 'coach' ? (
              <ReplyCard key={i} reply={entry.reply} mode={entry.mode} level={entry.level} phase={entry.phase} past />
            ) : (
              <p key={i} className="bubble">{entry.text}</p>
            ),
          )}
        </details>
      )}

      <div className="thread">
        {rows}
        {error && <p className="error">{error}</p>}
        <div ref={endRef} />
      </div>

      {thread && live && entries.length > 0 && !locked && (
        <form
          className="reply-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void ask(thread, draft);
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (draft.trim() && !loading) void ask(thread, draft);
              }
            }}
            placeholder={thread.mode === 'start' ? PHASE_PLACEHOLDERS[phaseOf(thread)] : 'Think out loud: what do you see?'}
            rows={2}
            maxLength={2000}
            disabled={loading}
          />
          <button type="submit" className="primary send" aria-label="Send" disabled={loading || !draft.trim()}>
            ↑
          </button>
        </form>
      )}

      <TeachFooter snapshot={snapshot} memory={memory} locked={locked} resetKey={challengeId} />
    </section>
  );
}

// Only shown after a run that failed on a visible case, and only until the code changes.
function FailingCase({ testCase }: { testCase: { input: string; expectedOutput: string; output: string; compilerMessage?: string } }) {
  return (
    <details className="failing">
      <summary>{testCase.compilerMessage ? 'See the compiler error' : 'See the failing test'}</summary>
      <div className="failing-body">
        {testCase.compilerMessage ? (
          <pre>{testCase.compilerMessage}</pre>
        ) : (
          <dl>
            <dt>Input</dt>
            <dd><pre>{testCase.input || ' '}</pre></dd>
            <dt>Expected</dt>
            <dd><pre>{testCase.expectedOutput || ' '}</pre></dd>
            <dt>Your output</dt>
            <dd><pre>{testCase.output || ' '}</pre></dd>
          </dl>
        )}
      </div>
    </details>
  );
}

function ReplyCard({
  reply,
  mode,
  level,
  phase,
  past = false,
  typing = false,
  footer = null,
}: {
  reply: CoachResponse;
  mode: Mode;
  level: number;
  phase?: Phase;
  past?: boolean;
  typing?: boolean;
  footer?: ReactNode;
}) {
  // Start-mode cards name their ladder phase; the 5-step ladder replaces the three level dots there.
  const label = mode === 'debug' ? CATEGORY_LABELS[reply.category] ?? reply.category : phase ? PHASE_LABELS[phase] : 'Hint';
  // Hard rule 2: a diagnosis says whether it was seen or guessed. Only a guess is worth flagging.
  const guess = mode === 'debug' && reply.evidence === 'likely';
  const [shown, done, finish] = useTypewriter(reply.message, typing);
  return (
    <div className={past ? 'card card-past' : 'card'} onClick={done ? undefined : finish}>
      <div className="card-top">
        <span className="card-label">
          {label}
          {guess && (
            <span className="guess" title="Not visible in Dojo's output: an educated guess from your code">
              {' '}· best guess
            </span>
          )}
        </span>
        {mode === 'debug' ? (
          <span className="steps" title={`Hint ${level} of ${MAX_LEVEL}`} aria-label={`Hint ${level} of ${MAX_LEVEL}`}>
            {Array.from({ length: MAX_LEVEL }, (_, i) => (
              <span key={i} className={i < level ? 'step on' : 'step'} />
            ))}
          </span>
        ) : (
          <span className="card-depth">Hint {level}</span>
        )}
      </div>
      <p className="prewrap">{shown}</p>
      {done && reply.question && (
        <div className="next-step">
          <span className="next-step-label">Your move</span>
          <p>{reply.question}</p>
        </div>
      )}
      {done && footer && <div className="card-foot">{footer}</div>}
    </div>
  );
}
