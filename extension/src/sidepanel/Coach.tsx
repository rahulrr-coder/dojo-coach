import { useEffect, useRef, useState } from 'react';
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

  // A new request continues the same conversation, so earlier hints stay visible.
  function start(next: Thread) {
    void ask(next);
  }

  const hasChallenge = !!snapshot.challenge;
  const result = snapshot.testResult;
  const failing = !!result && result.passed < result.total;
  const stale = failing && isStale(runCode.current.code, snapshot.code);
  const atMaxLevel = !!thread && thread.level >= MAX_LEVEL;
  const nextHint = nextFor(thread, 'start');
  const nextDebug = nextFor(thread, 'debug', failure);
  const lastCoach = entries.reduce((last, e, i) => (e.kind === 'coach' ? i : last), -1);

  return (
    <section className="coach">
      <div className="actions">
        <button
          type="button"
          className={failing ? '' : 'primary'}
          disabled={loading || locked || !hasChallenge || !nextHint}
          title={nextHint ? undefined : "You've had every hint for this one"}
          onClick={() => nextHint && start(nextHint)}
        >
          {thread?.mode === 'start' && nextHint ? `Next hint · ${nextHint.level}/${MAX_LEVEL}` : 'Get a hint'}
        </button>
        <button
          type="button"
          className={failing && !stale ? 'primary' : ''}
          disabled={loading || locked || !hasChallenge || !failing || stale || !nextDebug}
          title={
            !result
              ? 'Run the tests on Dojo first'
              : !failing
                ? 'All tests pass'
                : stale
                  ? 'You changed your code. Run the tests again first'
                  : nextDebug
                    ? undefined
                    : "You've had every hint for this failure"
          }
          onClick={() => nextDebug && start(nextDebug)}
        >
          {thread?.mode === 'debug' && thread.failure === failure && nextDebug
            ? `Dig deeper · ${nextDebug.level}/${MAX_LEVEL}`
            : 'Why did it fail?'}
        </button>
      </div>

      {stale && !locked && (
        <p className="notice">You've edited your code since this run. Run the tests on Dojo to check it.</p>
      )}

      {locked && (
        <p className="locked">Cold re-solve: try it on your own first. Run the tests when you're ready.</p>
      )}

      {entries.length === 0 && !loading && !error && !locked && (
        <p className="empty">
          {failing ? 'Tests failing? Ask why. I point you to the next step, never the code.' : 'Stuck? Ask for a hint. I point you to the next step, never the code.'}
        </p>
      )}

      <div className="thread">
        {entries.map((entry, i) =>
          entry.kind === 'coach' ? (
            <ReplyCard key={i} reply={entry.reply} mode={entry.mode} latest={i === lastCoach} />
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
          {atMaxLevel && <p className="try-yourself">That's all the help I'll give on this one. Your move.</p>}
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
              placeholder="Answer, or say what you're thinking…"
              rows={2}
              maxLength={2000}
              disabled={loading}
            />
            <button type="submit" className="primary send" disabled={loading || !draft.trim()} aria-label="Send">
              Send
            </button>
          </form>
        </div>
      )}

      <div className="teach">
        <button
          type="button"
          className="ghost"
          disabled={locked || !hasChallenge}
          onClick={() => void copyPrompt()}
          title="Copies a tutoring prompt for ChatGPT, Gemini or any AI. It's a better way to use AI, not a lock: if you ask it for the answer, it may give in."
        >
          {copied ? 'Copied' : 'Prefer your own AI? Copy a tutor prompt'}
        </button>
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

// The newest coach reply is the "next step"; older ones fold to one line (click to reopen).
function ReplyCard({ reply, mode, latest }: { reply: CoachResponse; mode: Mode; latest: boolean }) {
  const [open, setOpen] = useState(false);
  const label = CATEGORY_LABELS[reply.category] ?? reply.category;
  // Hard rule 2: a diagnosis says whether it was seen or guessed. Only a guess is worth flagging.
  const guess = mode === 'debug' && reply.evidence === 'likely';
  if (!latest && !open) {
    return (
      <button type="button" className="past" onClick={() => setOpen(true)} title="Show this hint again">
        <span className="past-label">{label}</span>
        <span className="past-text">{reply.question || reply.message}</span>
      </button>
    );
  }
  return (
    <div className={latest ? 'card' : 'card card-past'}>
      <p className="card-label">
        {label}
        {guess && (
          <span className="guess" title="Not visible in Dojo's output: an educated guess from your code">
            {' '}
            · best guess
          </span>
        )}
      </p>
      <p className="prewrap">{reply.message}</p>
      {reply.question && (
        <div className="next-step">
          <span className="next-step-label">Next step</span>
          <p>{reply.question}</p>
        </div>
      )}
    </div>
  );
}
