import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { BUILD_ID } from '../shared/build';
import { Coach } from './Coach';
import { useChallengeMemory } from './useMemory';
import { useResolve, type ResolveState } from './useResolve';
import { ComparisonCard, DueCards } from './ResolveCards';
import { attemptTrail, type ChallengeMemory } from '../shared/memory';
import type { DebugDump, DojoSnapshot, PanelMessage } from '../shared/messages';
import { LANGUAGE_LABELS } from '../shared/language';
import './styles.css';

const SHOW_DEBUG = import.meta.env.VITE_SHOW_DEBUG === 'true';

type Status = 'loading' | 'ready' | 'not-connected';

export function App() {
  const [snapshot, setSnapshot] = useState<DojoSnapshot | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const activeTabId = useRef<number | null>(null);
  const memory = useChallengeMemory(status === 'ready' ? snapshot : null);
  const resolve = useResolve(status === 'ready' ? snapshot : null, memory);

  useEffect(() => {
    // Ask the active tab's content script for its current state.
    async function loadActiveTab() {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTabId.current = tab?.id ?? null;
      if (tab?.id === undefined) {
        setSnapshot(null);
        setStatus('not-connected');
        return;
      }
      try {
        const res = (await chrome.tabs.sendMessage(tab.id, {
          type: 'DOJO_GET_SNAPSHOT',
        } satisfies PanelMessage)) as DojoSnapshot | null;
        setSnapshot(res);
        setStatus(res ? 'ready' : 'not-connected');
      } catch {
        // No content script in this tab (e.g. it was open before the extension loaded).
        setSnapshot(null);
        setStatus('not-connected');
      }
    }

    // Live updates pushed by the content script; ignore other tabs.
    function onMessage(msg: PanelMessage, sender: chrome.runtime.MessageSender) {
      if (msg?.type === 'DOJO_SNAPSHOT' && sender.tab?.id === activeTabId.current) {
        setSnapshot(msg.snapshot);
        setStatus('ready');
      }
    }

    const onActivated = () => void loadActiveTab();
    chrome.runtime.onMessage.addListener(onMessage);
    chrome.tabs.onActivated.addListener(onActivated);
    void loadActiveTab();
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.tabs.onActivated.removeListener(onActivated);
    };
  }, []);

  return (
    <main>
      <Header snapshot={status === 'ready' ? snapshot : null} memory={status === 'ready' ? memory : null} />
      {status === 'loading' && <p className="muted">Connecting to the Dojo tab…</p>}
      {status === 'not-connected' && (
        <p className="muted">
          Open a Dojo challenge in this tab. If one is already open, reload the page once so
          Dojo Coach can read it.
        </p>
      )}
      {status === 'ready' && snapshot && snapshot.build !== BUILD_ID && (
        <p className="warning">
          This tab is running an older Dojo Coach build, so results may be wrong. Open{' '}
          <code>chrome://extensions</code> and click reload on Dojo Coach; open Dojo tabs update
          automatically.
        </p>
      )}
      <DueCards items={resolve.dueOthers} />
      {status === 'ready' && snapshot && resolve.current && <ComparisonCard record={resolve.current} now={resolve.now} />}
      {status === 'ready' && snapshot && <SnapshotView snapshot={snapshot} memory={memory} locked={resolve.locked} />}
      {SHOW_DEBUG && (
        <details className="developer">
          <summary>Developer</summary>
          <DemoToggle resolve={resolve} />
          <DebugDumpButton tabId={activeTabId} />
          {status === 'ready' && snapshot && <DeveloperInfo snapshot={snapshot} />}
        </details>
      )}
    </main>
  );
}

function Header({ snapshot, memory }: { snapshot: DojoSnapshot | null; memory: ChallengeMemory | null }) {
  const challenge = snapshot?.challenge ?? null;
  // title is "Challenge #N: <first sentence>"; the label is shown separately.
  const summary = challenge ? challenge.title.replace(challenge.label, '').replace(/^[\s:.-]+/, '') : '';
  // "Attempts: 0/15 → 3/15" → "0/15 → 3/15": shown next to the chip as a quiet trail.
  const trail = attemptTrail(memory).replace(/^Attempts:\s*/, '');
  return (
    <header className="header">
      <div className="header-top">
        <h1 className="brand">
          <img src="icons/logo.svg" alt="" width={22} height={22} />
          Dojo Coach
        </h1>
        <div className="header-status">
          {trail && (
            <span className="header-trail" title={`Attempts: ${trail}`}>
              {trail}
            </span>
          )}
          {snapshot && <TestChip snapshot={snapshot} />}
        </div>
      </div>
      {challenge && (
        <div className="challenge-line">
          <span className="challenge-label">{challenge.label}</span>
          {summary && (
            <span className="challenge-summary" title={summary}>
              {summary}
            </span>
          )}
          <span className="pill">{LANGUAGE_LABELS[snapshot!.language]}</span>
        </div>
      )}
    </header>
  );
}

function TestChip({ snapshot }: { snapshot: DojoSnapshot }) {
  const result = snapshot.testResult;
  if (!result) return <span className="chip chip-none">Not run</span>;
  const allPassed = result.total > 0 && result.passed === result.total;
  return (
    <span className={allPassed ? 'chip chip-pass' : 'chip chip-fail'} title="Tests passed">
      {result.passed}/{result.total}
    </span>
  );
}

// Only rendered when VITE_SHOW_DEBUG=true. Demo mode shortens the cold re-solve
// delay from 48 hours to 2 minutes.
function DemoToggle({ resolve }: { resolve: ResolveState }) {
  return (
    <label className="demo-toggle">
      <input type="checkbox" checked={resolve.demo} onChange={(e) => resolve.setDemo(e.target.checked)} /> Demo mode (cold
      re-solve after 2 minutes, retry after 1)
    </label>
  );
}

// Developer-only (VITE_SHOW_DEBUG=true). Logs the left pane and test-result HTML so the
// text-based readers can be adjusted if Dojo's structure differs.
function DebugDumpButton({ tabId }: { tabId: MutableRefObject<number | null> }) {
  const [note, setNote] = useState('');

  async function dump() {
    if (tabId.current === null) return setNote('No active tab');
    try {
      const res = (await chrome.tabs.sendMessage(tabId.current, {
        type: 'DOJO_DEBUG_DUMP',
      } satisfies PanelMessage)) as DebugDump;
      console.log('[dojo-coach] left pane outerHTML:\n', res.leftPaneHtml);
      console.log('[dojo-coach] test result outerHTML:\n', res.testResultHtml);
      setNote(
        `Dumped left pane: ${res.leftPaneHtml?.length ?? 0} chars, test result: ` +
          `${res.testResultHtml?.length ?? 0} chars. See the Dojo tab's DevTools console.`,
      );
    } catch {
      setNote(
        'No answer from the Dojo tab. Its script may be an older build: reload Dojo Coach in chrome://extensions and try again.',
      );
    }
  }

  return (
    <div>
      <button type="button" onClick={dump}>
        Debug: dump left pane
      </button>
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}

function SnapshotView({
  snapshot,
  memory,
  locked,
}: {
  snapshot: DojoSnapshot;
  memory: ChallengeMemory | null;
  locked: boolean;
}) {
  const challenge = snapshot.challenge;
  const testCase = snapshot.testResult?.selectedCase;
  // A visible case whose output differs from the expected output.
  const failingCase =
    testCase && !testCase.hidden && testCase.output.trim() !== testCase.expectedOutput.trim()
      ? testCase
      : null;

  return (
    <>
      <Coach snapshot={snapshot} memory={memory} locked={locked} />

      {challenge && (
        <details className="fold">
          <summary>Problem details</summary>
          <div className="fold-body">
            {challenge.statement ? <p className="prewrap">{challenge.statement}</p> : <p className="muted">Statement not found</p>}
            {challenge.inputFormat && (
              <>
                <h3>Input format</h3>
                <p className="prewrap">{challenge.inputFormat}</p>
              </>
            )}
            {challenge.outputFormat && (
              <>
                <h3>Output format</h3>
                <p className="prewrap">{challenge.outputFormat}</p>
              </>
            )}
            {challenge.constraints && (
              <>
                <h3>Constraints</h3>
                <p className="prewrap">{challenge.constraints}</p>
              </>
            )}
            {challenge.examples && (
              <>
                <h3>Examples</h3>
                <p className="prewrap">{challenge.examples}</p>
              </>
            )}
          </div>
        </details>
      )}

      {failingCase && (
        <details className="fold">
          <summary>Failing case</summary>
          <div className="fold-body">
            <h3>Input</h3>
            <pre>{failingCase.input || ' '}</pre>
            <h3>Expected output</h3>
            <pre>{failingCase.expectedOutput || ' '}</pre>
            {failingCase.compilerMessage && (
              <>
                <h3>Compiler message</h3>
                <pre>{failingCase.compilerMessage}</pre>
              </>
            )}
            {(failingCase.output || !failingCase.compilerMessage) && (
              <>
                <h3>Your output</h3>
                <pre>{failingCase.output || ' '}</pre>
              </>
            )}
          </div>
        </details>
      )}
    </>
  );
}

// Only rendered when VITE_SHOW_DEBUG=true.
function DeveloperInfo({ snapshot }: { snapshot: DojoSnapshot }) {
  return (
    <div className="dev-info">
      <p className="muted small">
        Challenge ID {snapshot.challenge?.id ?? 'none'} · Updated{' '}
        {new Date(snapshot.updatedAt).toLocaleTimeString()}
      </p>
      <h3>Opened Dojo hints ({snapshot.openedHints?.length ?? 0})</h3>
      {(snapshot.openedHints ?? []).map((h, i) => (
        <pre key={i}>{h}</pre>
      ))}
      <h3>Your code</h3>
      {snapshot.code === null ? <p className="muted">Waiting for the editor…</p> : <pre>{snapshot.code || ' '}</pre>}
    </div>
  );
}
