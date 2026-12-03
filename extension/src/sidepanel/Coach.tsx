import { useEffect, useRef, useState, type ReactNode } from 'react';
import { failureSignature, isStale, nextFor } from '../shared/nextStep';
import type { DojoSnapshot } from '../shared/messages';
import {
  buildRequest,
  callCoach,
  CoachError,
  MAX_LEVEL,
  type Category,
  type CoachResponse,
  type Mode,
} from './api';
import { thinkingSteps } from '../shared/thinking';
import { ThinkingLog } from './ThinkingLog';
import { useTypewriter } from './useTypewriter';
import { introCopy } from '../shared/introCopy';
import { buildTeachPrompt } from '../shared/teachPrompt';
import { loadThread, saveThread, toSaved, type Entry, type Thread } from '../shared/thread';
import { buildHistorySummary, recordHint, recordReply, refOf, type ChallengeMemory } from '../shared/memory';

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
}: {
  snapshot: DojoSnapshot;
  memory: ChallengeMemory | null;
  locked?: boolean;
  onBusy?: (busy: boolean) => void;
  onYourTurn?: () => void;
}) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [manualPrompt, setManualPrompt] = useState('');
  // The facts shown while waiting, and how long the wait took (set when the reply lands).
  const [thinking, setThinking] = useState<{ steps: string[]; done: boolean; seconds: number } | null>(null);
  // Only the newest reply types itself out; restored threads render instantly.
  const [typingReply, setTypingReply] = useState<CoachResponse | null>(null);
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
    setCopied(false);
    setManualPrompt('');
    setThinking(null);
    setTypingReply(null);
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
    setThinking({ steps: thinkingSteps(snapshot, next.mode, memory), done: false, seconds: 0 });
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
      setThinking((t) => (t ? { ...t, done: true, seconds: (Date.now() - startedAt) / 1000 } : t));
      setTypingReply(res);
      setEntries((e) => [...e, { kind: 'coach', reply: res, level: next.level, mode: next.mode }]);
      if (studentReply) setDraft('');
    } catch (err) {
      setThinking(null);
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

  // A new request continues the same conversation, so earlier hints stay visible.
  function start(next: Thread) {
    void ask(next);
  }

  const hasChallenge = !!snapshot.challenge;
  const result = snapshot.testResult;
  const failing = !!result && result.passed < result.total;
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
  const recent = entries.slice(cut);

  const shownCase = result?.selectedCase && !result.selectedCase.hidden ? result.selectedCase : null;
  const failingCase =
    freshFailure && shownCase && (shownCase.compilerMessage || shownCase.output.trim() !== shownCase.expectedOutput.trim())
      ? shownCase
      : null;

  const intro = introCopy(snapshot, freshFailure);
  // Keys are absolute entry indexes, so a card keeps its typewriter state while the list grows.
  const rows: ReactNode[] = recent.map((entry, i) => {
    const key = `e${cut + i}`;
    return entry.kind === 'coach' ? (
      <ReplyCard
        key={key}
        reply={entry.reply}
        mode={entry.mode}
        level={entry.level}
        typing={entry.reply === typingReply}
        footer={
          live && thread && i === recent.length - 1 && entry.mode === thread.mode ? (
            <>
              <button type="button" className="primary fix-it" onClick={() => onYourTurn?.()}>
                I'll fix it myself
              </button>
              {deeper ? (
                <button type="button" className="deeper" disabled={loading} onClick={() => void ask(deeper)}>
                  Still stuck? Bigger hint
                </button>
              ) : (
                <span className="last-hint">That was the last hint. Your move.</span>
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
    rows.splice(Math.max(at, 0), 0, <ThinkingLog key="think" steps={thinking.steps} done={thinking.done} seconds={thinking.seconds} />);
  }


  return (
    <section className="coach">
      {entries.length === 0 && !loading && !locked && (
        <div className="intro">
          {intro.label && <p className="intro-label">{intro.label}</p>}
          <p className="intro-title">{intro.title}</p>
          <p className="intro-sub">{intro.sub}</p>
        </div>
      )}

      {stale && !locked && <p className="notice">You changed your code. Run the tests on Dojo to see if it works.</p>}
      {locked && <p className="locked">Cold re-solve: try it on your own first. Run the tests when you're ready.</p>}

      {failingCase && <FailingCase testCase={failingCase} />}

      {(primary || secondary) && (
        <div className="actions">
          {primary && (
            <button type="button" className="primary" disabled={loading} onClick={() => start(primary)}>
              {primary.mode === 'debug' ? 'Why did it fail?' : 'Get a hint'}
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
              <ReplyCard key={i} reply={entry.reply} mode={entry.mode} level={entry.level} past />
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
            placeholder="Think out loud: what do you see?"
            rows={1}
            maxLength={2000}
            disabled={loading}
          />
          <button type="submit" className="primary send" aria-label="Send" disabled={loading || !draft.trim()}>
            ↑
          </button>
        </form>
      )}

      <div className="teach">
        <div className="foot-row">
          <span className="foot-note">never writes your code</span>
          <button
            type="button"
            className="link quiet copy-btn"
            disabled={locked || !hasChallenge}
            onClick={() => void copyPrompt()}
            title="Copies a tutoring prompt for ChatGPT, Gemini or any AI. It's a better way to use AI, not a lock: if you ask it for the answer, it may give in."
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
              <path d="M10.5 3.5v-1a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1" />
            </svg>
            {copied ? 'Copied' : 'Copy prompt for another AI'}
          </button>
        </div>
        {manualPrompt && (
          <>
            <p className="muted small">Couldn't copy automatically: select and copy this text.</p>
            <textarea className="manual-prompt" readOnly value={manualPrompt} rows={6} onFocus={(e) => e.currentTarget.select()} />
          </>
        )}
      </div>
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
  past = false,
  typing = false,
  footer = null,
}: {
  reply: CoachResponse;
  mode: Mode;
  level: number;
  past?: boolean;
  typing?: boolean;
  footer?: ReactNode;
}) {
  const label = mode === 'debug' ? CATEGORY_LABELS[reply.category] ?? reply.category : 'Hint';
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
        <span className="steps" title={`Hint ${level} of ${MAX_LEVEL}`} aria-label={`Hint ${level} of ${MAX_LEVEL}`}>
          {Array.from({ length: MAX_LEVEL }, (_, i) => (
            <span key={i} className={i < level ? 'step on' : 'step'} />
          ))}
        </span>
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
