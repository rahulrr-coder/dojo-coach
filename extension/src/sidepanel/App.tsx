import { useEffect, useRef, useState } from 'react';
import { BUILD_ID } from '../shared/build';
import { Coach } from './Coach';
import { useChallengeMemory } from './useMemory';
import { useResolve } from './useResolve';
import { ComparisonCard, DueCards } from './ResolveCards';
import { attemptTrail, type ChallengeMemory } from '../shared/memory';
import type { DojoSnapshot, PanelMessage } from '../shared/messages';
import { LANGUAGE_LABELS } from '../shared/language';
import { isOverlay, sendLayout } from '../shared/layout';
import './styles.css';

type Status = 'loading' | 'ready' | 'not-connected';

export function App() {
  const [snapshot, setSnapshot] = useState<DojoSnapshot | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const activeTabId = useRef<number | null>(null);
  const memory = useChallengeMemory(status === 'ready' ? snapshot : null);
  const resolve = useResolve(status === 'ready' ? snapshot : null, memory);
  const [busy, setBusy] = useState(false); // a coach request is in flight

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
      <div className={busy ? 'hairline busy' : 'hairline'} aria-hidden="true" />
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
      {status === 'ready' && snapshot && (
        <Coach
          snapshot={snapshot}
          memory={memory}
          locked={resolve.locked}
          onBusy={setBusy}
          onYourTurn={() => sendLayout('pill')}
        />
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
          {isOverlay() && (
            <>
              <button type="button" className="win-btn" aria-label="Minimise" onClick={() => sendLayout('pill')}>
                –
              </button>
              <button type="button" className="win-btn" aria-label="Close" onClick={() => sendLayout('closed')}>
                ×
              </button>
            </>
          )}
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
