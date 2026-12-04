import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createSquad,
  getLeaderboardOptIn,
  globalLeaderboard,
  joinSquad,
  leaveSquad,
  listMySquads,
  setLeaderboardOptIn,
  squadLeaderboard,
  type BoardRow,
  type Squad,
} from '../api';
import '../squads.css';

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function Board({ rows, empty }: { rows: BoardRow[]; empty: string }) {
  if (rows.length === 0) return <p className="faint">{empty}</p>;
  return (
    <div className="sq-scroll">
      <table className="sq-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Name</th>
            <th scope="col" className="num">Points</th>
            <th scope="col" className="num">Solved</th>
            <th scope="col" className="num">On own</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.rank}-${i}`} className={r.isMe ? 'me' : undefined} aria-current={r.isMe ? 'true' : undefined}>
              <td>{r.rank}</td>
              <td>
                {r.name}
                {r.isMe && <span className="sq-you"> (you)</span>}
              </td>
              <td className="num">{pts(r.points)}</td>
              <td className="num">{r.solved}</td>
              <td className="num">{r.unaided}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Squads({ userId }: { userId: string }) {
  const [squads, setSquads] = useState<Squad[] | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [copied, setCopied] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [boardError, setBoardError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [optIn, setOptIn] = useState<boolean | null>(null);
  const [globalRows, setGlobalRows] = useState<BoardRow[] | null>(null);
  const [globalError, setGlobalError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setSquads(await listMySquads(userId));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
    getLeaderboardOptIn(userId).then(setOptIn, (e: Error) => setGlobalError(e.message));
  }, [refresh, userId]);

  useEffect(() => {
    if (optIn !== true) {
      setGlobalRows(null);
      return;
    }
    let live = true;
    globalLeaderboard().then(
      (r) => live && (setGlobalRows(r), setGlobalError('')),
      (e: Error) => live && setGlobalError(e.message),
    );
    return () => {
      live = false;
    };
  }, [optIn]);

  useEffect(() => {
    setConfirmLeave(false);
    setBoard(null);
    setBoardError('');
    if (!selected) return;
    let live = true;
    squadLeaderboard(selected).then(
      (r) => live && setBoard(r),
      (e: Error) => live && setBoardError(e.message),
    );
    return () => {
      live = false;
    };
  }, [selected]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const made = await createSquad(name);
      setName('');
      setNewCode(made.code);
      await refresh();
      setSelected(made.id);
    });
  };

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const id = await joinSquad(code);
      setCode('');
      await refresh();
      setSelected(id);
    });
  };

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setCopied('');
      setError('Could not copy. Select the code and copy it by hand.');
    }
  }

  function onLeave() {
    if (!selected) return;
    void run(async () => {
      await leaveSquad(selected, userId);
      setSelected(null);
      setNewCode('');
      await refresh();
    });
  }

  function onToggle(next: boolean) {
    setBusy(true);
    setGlobalError('');
    setLeaderboardOptIn(userId, next)
      .then(() => setOptIn(next))
      .catch((e: Error) => setGlobalError(e.message))
      .finally(() => setBusy(false));
  }

  const current = squads?.find((s) => s.id === selected) ?? null;
  const me = globalRows?.find((r) => r.isMe);

  return (
    <div className="sq">
      <h1>Squads</h1>
      {/* Creating a squad is Kalvium-only (the database says so); anyone can join with a code. */}
      <p className="faint sq-lead">Study with friends. Members of a squad see each other&apos;s name and points, never problems, code or emails.</p>

      <details className="sq-how">
        <summary>How points work</summary>
        <p>
          Each problem counts once: <strong>3</strong> points if you solve it on your own, <strong>2</strong> with a light hint,{' '}
          <strong>1</strong> if you needed a level 2 hint, <strong>0.5</strong> for level 3. It rewards solving on your own, not using hints.
        </p>
      </details>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="sq-forms">
        <form onSubmit={onCreate} className="sq-card">
          <label className="field">
            Create a squad
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Squad name" autoComplete="off" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy || name.trim().length < 2}>
            Create
          </button>
        </form>
        <form onSubmit={onJoin} className="sq-card">
          <label className="field">
            Join with a code
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ABC234" autoComplete="off" className="sq-code-input" />
          </label>
          <button type="submit" className="btn btn-quiet" disabled={busy || code.trim().length === 0}>
            Join
          </button>
        </form>
      </div>

      {newCode && (
        <p className="sq-invite" role="status">
          Squad created. Share this code: <strong className="sq-code">{newCode}</strong>{' '}
          <button type="button" className="btn-text" onClick={() => void copy(newCode)}>
            {copied === newCode ? 'Copied' : 'Copy'}
          </button>
        </p>
      )}

      <h2 className="sq-h">My squads</h2>
      {squads === null ? (
        <p className="faint">Loading…</p>
      ) : squads.length === 0 ? (
        <p className="faint">You are not in a squad yet. Create one or join with a code.</p>
      ) : (
        <ul className="sq-list">
          {squads.map((s) => (
            <li key={s.id}>
              <button type="button" className="sq-item" aria-pressed={s.id === selected} onClick={() => setSelected(s.id === selected ? null : s.id)}>
                <span className="sq-name">{s.name}</span>
                <span className="faint">
                  {s.members} {s.members === 1 ? 'member' : 'members'} · {s.code}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {current && (
        <section className="sq-card sq-board" aria-label={`${current.name} leaderboard`}>
          <div className="sq-board-head">
            <h2>{current.name}</h2>
            <span className="faint">
              Code <span className="sq-code">{current.code}</span>{' '}
              <button type="button" className="btn-text" onClick={() => void copy(current.code)}>
                {copied === current.code ? 'Copied' : 'Copy'}
              </button>
            </span>
          </div>
          {boardError ? (
            <p role="alert" className="error">
              {boardError}
            </p>
          ) : board === null ? (
            <p className="faint">Loading…</p>
          ) : (
            <Board rows={board} empty="No scores yet." />
          )}
          {confirmLeave ? (
            <p className="sq-confirm">
              Leave {current.name}?{' '}
              <button type="button" className="btn btn-danger solid" disabled={busy} onClick={onLeave}>
                Yes, leave
              </button>{' '}
              <button type="button" className="btn-text" onClick={() => setConfirmLeave(false)}>
                Stay
              </button>
            </p>
          ) : (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmLeave(true)}>
              Leave squad
            </button>
          )}
        </section>
      )}

      <h2 className="sq-h">Global board</h2>
      <label className="sq-toggle">
        <input type="checkbox" checked={optIn === true} disabled={busy || optIn === null} onChange={(e) => onToggle(e.target.checked)} />
        <span>Show my name and points on the global board</span>
      </label>
      {globalError && (
        <p role="alert" className="error">
          {globalError}
        </p>
      )}
      {optIn === true && globalRows && (
        <>
          {me && <p>Your rank: <strong>#{me.rank}</strong></p>}
          <Board rows={globalRows} empty="Nobody is on the board yet." />
        </>
      )}
      {optIn === false && <p className="faint">Off by default. Turn it on to see the top 20 and your rank.</p>}
    </div>
  );
}
