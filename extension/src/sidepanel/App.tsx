import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { BUILD_ID } from '../shared/build';
import { Coach } from './Coach';
import type { DebugDump, DojoSnapshot, PanelMessage } from '../shared/messages';
import './styles.css';

const STATEMENT_PREVIEW_LINES = 6;

type Status = 'loading' | 'ready' | 'not-connected';

export function App() {
  const [snapshot, setSnapshot] = useState<DojoSnapshot | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const activeTabId = useRef<number | null>(null);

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
      <header>
        <h1>Dojo Coach</h1>
      </header>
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
      {status === 'ready' && snapshot && <SnapshotView snapshot={snapshot} />}
      <details className="developer">
        <summary>Developer</summary>
        <DebugDumpButton tabId={activeTabId} />
      </details>
    </main>
  );
}

// TODO: remove before demo. Logs the left pane and test-result HTML so the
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

function SnapshotView({ snapshot }: { snapshot: DojoSnapshot }) {
  const challenge = snapshot.challenge;
  const preview = (challenge?.statement ?? '').split('\n').filter(Boolean).slice(0, STATEMENT_PREVIEW_LINES);
  const result = snapshot.testResult;
  const allPassed = result && result.total > 0 && result.passed === result.total;
  const testCase = result?.selectedCase;

  return (
    <>
      <section>
        <h2>Challenge</h2>
        {challenge ? (
          <>
            <p className="title">{challenge.title}</p>
            {preview.length > 0 ? (
              preview.map((line, i) => <p key={i}>{line}</p>)
            ) : (
              <p className="muted">Statement not found</p>
            )}
            {challenge.constraints && (
              <>
                <h3>Constraints</h3>
                <p className="prewrap">{challenge.constraints}</p>
              </>
            )}
            <p className="muted small">ID {challenge.id}</p>
          </>
        ) : (
          <p className="muted">No "Challenge #N" label found on the page</p>
        )}
      </section>

      <Coach snapshot={snapshot} />

      <section>
        <h2>Test result</h2>
        {result ? (
          <>
            <p className={allPassed ? 'badge pass' : 'badge fail'}>
              Passed {result.passed}/{result.total}
            </p>
            {testCase?.hidden && <p className="muted">Selected case: hidden test case</p>}
            {testCase && !testCase.hidden && (
              <>
                <h3>Input</h3>
                <pre>{testCase.input || ' '}</pre>
                <h3>Expected output</h3>
                <pre>{testCase.expectedOutput || ' '}</pre>
                <h3>Your output</h3>
                <pre>{testCase.output || ' '}</pre>
              </>
            )}
            {!testCase && <p className="muted">Selected test case not found</p>}
          </>
        ) : (
          <p className="muted">No test run yet</p>
        )}
      </section>

      <section>
        <h2>Your code</h2>
        {snapshot.code === null ? (
          <p className="muted">Waiting for the editor…</p>
        ) : (
          <pre>{snapshot.code || ' '}</pre>
        )}
      </section>

      <footer className="muted">Updated {new Date(snapshot.updatedAt).toLocaleTimeString()}</footer>
    </>
  );
}
