import { useState } from 'react';
import { startOver } from '../shared/startOver';

// Small link at the bottom of the panel. Asks inline (no browser dialog), then clears
// this problem's saved data and tells the app to start the panel fresh.
export function StartOver({ id, onDone }: { id: string; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!asking) {
    return (
      <div className="start-over">
        <button type="button" className="link quiet" onClick={() => setAsking(true)}>
          Start this problem over
        </button>
      </div>
    );
  }
  return (
    <div className="start-over asking" role="group" aria-label="Start this problem over">
      <span>Clear the hints, runs and progress for this problem? Your code stays.</span>
      <button
        type="button"
        className="link danger"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await startOver(id);
          setBusy(false);
          setAsking(false);
          onDone();
        }}
      >
        Yes, start over
      </button>
      <button type="button" className="link quiet" onClick={() => setAsking(false)}>
        Cancel
      </button>
    </div>
  );
}
