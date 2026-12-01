import { useEffect, useRef, useState } from 'react';
import type { DojoSnapshot } from '../shared/messages';
import {
  buildRequest,
  callCoach,
  CoachError,
  MAX_LEVEL,
  type Category,
  type CoachResponse,
  type Endpoint,
  type Mode,
} from './api';
import { buildTeachPrompt } from '../shared/teachPrompt';
import { STAGES, stageChipText, stageInfo, type Stage } from '../shared/umpire';
import { attemptTrail, buildHistorySummary, recordHint, recordReply, refOf, type ChallengeMemory } from '../shared/memory';

const CATEGORY_LABELS: Record<Category, string> = {
  approach: 'Approach',
  syntax: 'Syntax error',
  runtime: 'Runtime error',
  logic: 'Logic',
  edge_case: 'Edge case',
  efficiency: 'Efficiency',
  constraint_violation: 'Constraint broken',
  unknown: 'Need more evidence',
};

// Which request we're in and at what level.
interface Thread {
  endpoint: Endpoint;
  mode: Mode;
  level: number;
}

// One entry in the conversation shown to the student.
type Entry =
  | { kind: 'coach'; reply: CoachResponse; level: number; mode: Mode }
  | { kind: 'student'; text: string };

export function Coach({
  snapshot,
  memory,
  locked = false,
}: {
  snapshot: DojoSnapshot;
  memory: ChallengeMemory | null;
  locked?: boolean;
}) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [manualPrompt, setManualPrompt] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  // A new challenge starts a new conversation.
  useEffect(() => {
    setThread(null);
    setEntries([]);
    setDraft('');
    setError('');
    setCopied(false);
    setManualPrompt('');
  }, [snapshot.challengeKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length, loading]);

  async function ask(next: Thread, studentReply = '') {
    setLoading(true);
    setError('');
    if (studentReply) setEntries((e) => [...e, { kind: 'student', text: studentReply.trim() }]);
    try {
      // Uses the latest snapshot, so the coach sees the current code and test result.
      // The summary covers earlier hints and replies, so this hint builds on them.
      const summary = buildHistorySummary(memory);
      const res = await callCoach(
        next.endpoint,
        buildRequest(snapshot, next.mode, next.level, studentReply, summary),
      );
      const ref = refOf(snapshot);
      if (ref) {
        void recordHint(ref, {
          mode: next.mode,
          level: next.level,
          category: res.category,
          stage: res.stage,
          message: res.message,
        });
        if (studentReply.trim()) void recordReply(ref, studentReply.trim());
      }
      setThread(next);
      setEntries((e) => [...e, { kind: 'coach', reply: res, level: next.level, mode: next.mode }]);
      if (studentReply) setDraft('');
    } catch (err) {
      setError(err instanceof CoachError ? err.message : `Unexpected error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  // Must run straight from the click so the browser allows the clipboard write.
  async function copyPrompt() {
    const text = buildTeachPrompt(snapshot, memory);
    try {
      await navigator.clipboard.writeText(text);
      setManualPrompt('');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setManualPrompt(text); // show it so the student can select and copy it
    }
  }

  function start(next: Thread) {
    setEntries([]);
    void ask(next);
  }

  const hasChallenge = !!snapshot.challenge;
  const result = snapshot.testResult;
  const failing = !!result && result.passed < result.total;
  const atMaxLevel = !!thread && thread.level >= MAX_LEVEL;

  const trail = attemptTrail(memory);
  const lastCoach = [...entries].reverse().find((e) => e.kind === 'coach');
  const currentStage = lastCoach?.kind === 'coach' ? lastCoach.reply.stage : undefined;

  return (
    <section className="coach">
      {trail && <p className="trail">{trail}</p>}
      {currentStage && <StageStrip current={currentStage} />}
      <div className="actions">
        <button
          type="button"
          className="primary"
          disabled={loading || locked || !hasChallenge}
          onClick={() => start({ endpoint: '/coach', mode: 'start', level: 1 })}
        >
          Get a hint
        </button>
        <button
          type="button"
          className={failing ? 'primary danger' : ''}
          disabled={loading || locked || !hasChallenge || !result}
          title={result ? undefined : 'Run the tests on Dojo first'}
          onClick={() => start({ endpoint: '/diagnose', mode: 'debug', level: 1 })}
        >
          Why did it fail?
        </button>
      </div>

      <div className="teach">
        <button type="button" disabled={locked || !hasChallenge} onClick={() => void copyPrompt()}>
          {copied ? 'Copied' : 'Copy prompt for my AI'}
        </button>
        <p className="muted small">
          Works in any AI assistant. It's a better way to use AI, not a lock: if you ask it for the answer, it may give
          in.
        </p>
        {manualPrompt && (
          <>
            <p className="muted small">Couldn't copy automatically: select and copy this text.</p>
            <textarea className="manual-prompt" readOnly value={manualPrompt} rows={6} onFocus={(e) => e.currentTarget.select()} />
          </>
        )}
      </div>

      {locked && (
        <p className="locked">Cold re-solve: try it on your own first. Run the tests when you're ready.</p>
      )}

      {entries.length === 0 && !loading && !error && !locked && (
        <div className="empty">
          <p className="empty-title">Stuck? Ask me.</p>
          <p className="muted">
            I'll point you in the right direction, one step at a time. I'll never write the code for you.
          </p>
          {!result && <p className="muted small">Run the tests on Dojo to unlock "Why did it fail?".</p>}
        </div>
      )}

      <div className="thread">
        {entries.map((entry, i) =>
          entry.kind === 'coach' ? (
            <ReplyCard key={i} reply={entry.reply} level={entry.level} mode={entry.mode} />
          ) : (
            <p key={i} className="bubble">
              {entry.text}
            </p>
          ),
        )}
        {loading && (
          <p className="loading">
            <span className="spinner" aria-hidden="true" /> Thinking…
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <div ref={endRef} />
      </div>

      {thread && entries.length > 0 && !locked && (
        <div className="followup">
          {atMaxLevel ? (
            <p className="try-yourself">That's all the help I'll give on this one. Try it yourself now, you've got this.</p>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() => void ask({ ...thread, level: thread.level + 1 })}
            >
              Next hint
            </button>
          )}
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
              placeholder="Answer the question or say what you're thinking…"
              rows={2}
              maxLength={2000}
              disabled={loading}
            />
            <button type="submit" className="primary" disabled={loading || !draft.trim()}>
              Send
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

// U M P I R E: the current step is highlighted.
function StageStrip({ current }: { current: Stage }) {
  return (
    <div className="umpire" aria-label="UMPIRE steps">
      {STAGES.map((s) => (
        <span key={s.key} className={s.key === current ? 'step on' : 'step'} title={`${s.label}: ${s.tip}`}>
          {s.letter}
        </span>
      ))}
    </div>
  );
}

function LevelDots({ level }: { level: number }) {
  return (
    <span className="dots" aria-label={`Hint level ${level} of ${MAX_LEVEL}`} title={`Level ${level} of ${MAX_LEVEL}`}>
      {Array.from({ length: MAX_LEVEL }, (_, i) => (
        <span key={i} className={i < level ? 'dot on' : 'dot'} />
      ))}
    </span>
  );
}

function ReplyCard({ reply, level, mode }: { reply: CoachResponse; level: number; mode: Mode }) {
  const label = CATEGORY_LABELS[reply.category] ?? reply.category;
  const observed = reply.evidence === 'observed';
  return (
    <div className={`card ${mode === 'debug' ? 'card-debug' : 'card-hint'}`}>
      {reply.stage && (
        <p className="stage-chip" title={stageInfo(reply.stage).tip}>
          {stageChipText(reply.stage)}
        </p>
      )}
      <div className="card-head">
        <span className="category">{label}</span>
        <span
          className={observed ? 'evidence observed' : 'evidence likely'}
          title={observed ? 'Seen directly on the page' : 'An educated guess from your code'}
        >
          {observed ? 'Observed' : 'Likely'}
        </span>
        <LevelDots level={level} />
      </div>
      <p className="prewrap">{reply.message}</p>
      {reply.question && <p className="question">{reply.question}</p>}
    </div>
  );
}
