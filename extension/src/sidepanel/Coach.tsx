import { useEffect, useState } from 'react';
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

const CATEGORY_LABELS: Record<Category, string> = {
  approach: 'Approach',
  syntax: 'Syntax error',
  runtime: 'Runtime error',
  logic: 'Logic',
  edge_case: 'Edge case',
  efficiency: 'Efficiency',
  constraint_violation: 'Constraint violation',
  unknown: 'Need more evidence',
};

// The conversation so far: which request we're in and at what level.
interface Thread {
  endpoint: Endpoint;
  mode: Mode;
  level: number;
}

export function Coach({ snapshot }: { snapshot: DojoSnapshot }) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [reply, setReply] = useState<CoachResponse | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // A new challenge starts a new conversation.
  useEffect(() => {
    setThread(null);
    setReply(null);
    setDraft('');
    setError('');
  }, [snapshot.challengeKey]);

  async function ask(next: Thread, studentReply = '') {
    setLoading(true);
    setError('');
    try {
      // Uses the latest snapshot, so the coach sees the current code and test result.
      const res = await callCoach(next.endpoint, buildRequest(snapshot, next.mode, next.level, studentReply));
      setThread(next);
      setReply(res);
      if (studentReply) setDraft('');
    } catch (err) {
      setError(err instanceof CoachError ? err.message : `Unexpected error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  const hasChallenge = !!snapshot.challenge;
  const hasTestResult = !!snapshot.testResult;
  const atMaxLevel = !!thread && thread.level >= MAX_LEVEL;

  return (
    <section className="coach">
      <h2>Coach</h2>
      <div className="actions">
        <button
          type="button"
          disabled={loading || !hasChallenge}
          onClick={() => ask({ endpoint: '/coach', mode: 'start', level: 1 })}
        >
          Get a hint
        </button>
        <button
          type="button"
          disabled={loading || !hasChallenge || !hasTestResult}
          title={hasTestResult ? undefined : 'Run the tests first'}
          onClick={() => ask({ endpoint: '/diagnose', mode: 'debug', level: 1 })}
        >
          Why did it fail?
        </button>
      </div>
      {!hasTestResult && <p className="muted small">Run the tests on Dojo to enable "Why did it fail?".</p>}

      {loading && (
        <p className="loading">
          <span className="spinner" aria-hidden="true" /> Thinking…
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {reply && thread && (
        <>
          <ReplyCard reply={reply} level={thread.level} />
          <div className="actions">
            <button
              type="button"
              disabled={loading || atMaxLevel}
              onClick={() => ask({ ...thread, level: thread.level + 1 })}
            >
              {atMaxLevel ? 'No more hint levels' : `Next hint (level ${thread.level + 1})`}
            </button>
          </div>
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
              placeholder="Answer the question or say what you're thinking…"
              rows={3}
              maxLength={2000}
              disabled={loading}
            />
            <button type="submit" disabled={loading || !draft.trim()}>
              Send
            </button>
          </form>
        </>
      )}
    </section>
  );
}

function ReplyCard({ reply, level }: { reply: CoachResponse; level: number }) {
  const label = CATEGORY_LABELS[reply.category] ?? reply.category;
  const observed = reply.evidence === 'observed';
  return (
    <div className="card">
      <div className="card-head">
        <span className="category">{label}</span>
        <span className={observed ? 'evidence observed' : 'evidence likely'}>
          {observed ? 'Observed' : 'Likely'}
        </span>
        <span className="muted small level">
          Level {level} of {MAX_LEVEL}
        </span>
      </div>
      <p className="prewrap">{reply.message}</p>
      {reply.question && <p className="question">{reply.question}</p>}
    </div>
  );
}
