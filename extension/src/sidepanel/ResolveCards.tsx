import { firstTimeText, retryText, timeUntil, verdict, type ResolveRecord } from '../shared/resolve';

// "Ready for a cold re-solve": the student opens the challenge on Dojo themselves.
export function DueCards({ items }: { items: ResolveRecord[] }) {
  return (
    <>
      {items.map((r) => (
        <div
          key={r.id}
          className="resolve-banner"
          title="Open it on Dojo and solve it on your own. The coach stays off until you run the tests."
        >
          <span className="resolve-banner-icon" aria-hidden="true">↻</span>
          <span className="resolve-banner-label">Re-solve ready</span>
          <span className="resolve-banner-title">{r.title}</span>
        </div>
      ))}
    </>
  );
}

// First time vs this time, shown on the challenge itself once the re-solve is settled.
export function ComparisonCard({ record, now }: { record: ResolveRecord; now: number }) {
  if (record.status === 'pending') return null;
  const passed = record.status === 'passed';
  if (!passed && now >= record.dueAt) return null; // due again: the lock message takes over
  return (
    <div className={`resolve-card ${passed ? 'won' : 'retry'}`}>
      <p className="resolve-title">Cold re-solve</p>
      <table className="compare">
        <tbody>
          <tr>
            <th>First time</th>
            <td>{firstTimeText(record)}</td>
          </tr>
          <tr>
            <th>This time</th>
            <td>{retryText(record)}</td>
          </tr>
        </tbody>
      </table>
      <p className="verdict">{verdict(record)}</p>
      {!passed && <p className="muted small">It comes back in about {timeUntil(record.dueAt - now)}.</p>}
    </div>
  );
}
