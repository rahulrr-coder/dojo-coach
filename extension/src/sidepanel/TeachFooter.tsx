import { useState } from 'react';
import type { DojoSnapshot } from '../shared/messages';
import type { ChallengeMemory } from '../shared/memory';
import { buildTeachPrompt } from '../shared/teachPrompt';

// Footer on every panel state: "never writes your code" + the copy-prompt button.
export function TeachFooter({
  snapshot,
  memory,
  locked,
  resetKey,
}: {
  snapshot: DojoSnapshot;
  memory: ChallengeMemory | null;
  locked: boolean;
  resetKey: string;
}) {
  const [copied, setCopied] = useState(false);
  const [manualPrompt, setManualPrompt] = useState('');
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setCopied(false);
    setManualPrompt('');
  }

  // Must run straight from the click so the browser allows the clipboard write.
  async function copyPrompt() {
    const text = buildTeachPrompt(snapshot, memory);
    if (await copyText(text)) {
      setManualPrompt('');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setCopied(false);
      setManualPrompt(text); // show it so the student can select and copy it
    }
  }

  return (
    <div className="teach">
      <div className="foot-row">
        <span className="foot-note">never writes your code</span>
        <button
          type="button"
          className="link quiet copy-btn"
          disabled={locked || !snapshot.challenge}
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
  );
}

// The Clipboard API can be blocked inside the overlay iframe by the page's permissions
// policy. Check before calling it (so Chrome logs no violation), then fall back to the
// older copy command on a hidden textarea, which still works from the click.
async function copyText(text: string): Promise<boolean> {
  const policy = (document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean } }).permissionsPolicy;
  const apiAllowed = !policy || policy.allowsFeature('clipboard-write');
  if (apiAllowed && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to the copy command
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:-1000px;opacity:0;';
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}
