import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createSquad, isKalviumEmail, mentorGetInvites, mentorOverview, mentorRemoveMember, mentorSetInvites, mentorSquadMembers, type Invite, type MentorMember, type MentorSquad } from '../api';
import { isInactive, lastActive, parseEmails, sortMembers, type SortKey } from '../lib/mentor';
import '../squads.css';
import '../mentor.css';

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const SORTS: Array<[SortKey, string]> = [
  ['points', 'Points'],
  ['week', 'This week'],
  ['last', 'Last active'],
];

export default function Mentors({ email }: { email: string | undefined }) {
  if (!isKalviumEmail(email)) return <p className="faint">Kalvium accounts only.</p>;
  return <MentorBoard />;
}

function MentorBoard() {
  const [squads, setSquads] = useState<MentorSquad[] | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [copied, setCopied] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [members, setMembers] = useState<MentorMember[] | null>(null);
  const [sort, setSort] = useState<SortKey>('points');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [inviteText, setInviteText] = useState('');

  const refresh = useCallback(async () => {
    try {
      setSquads(await mentorOverview());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadMembers = useCallback(async (id: string) => {
    try {
      setMembers(await mentorSquadMembers(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  const loadInvites = useCallback(async (id: string) => {
    try {
      const list = await mentorGetInvites(id);
      setInvites(list);
      setInviteText(list.map((i) => i.email).join('\n'));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    setMembers(null);
    setConfirm(null);
    setInvites(null);
    setInviteText('');
    if (selected) {
      void loadMembers(selected);
      void loadInvites(selected);
    }
  }, [selected, loadMembers, loadInvites]);

  const onSaveInvites = () =>
    void run(async () => {
      await mentorSetInvites(selected!, parseEmails(inviteText));
      await loadInvites(selected!);
    });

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

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      setError('Could not copy. Select the code and copy it by hand.');
    }
  }

  const onRemove = (userId: string) =>
    void run(async () => {
      await mentorRemoveMember(selected!, userId);
      setConfirm(null);
      await Promise.all([loadMembers(selected!), refresh()]);
    });

  const current = squads?.find((s) => s.id === selected) ?? null;
  const rows = members ? sortMembers(members, sort) : [];

  return (
    <div className="sq mt">
      <h1 className="mt-title">
        <span className="mt-mark" aria-hidden="true">K</span>
        Dojo Coach for Kalvium
      </h1>
      <p className="faint sq-lead">Mentors see display names and solve counts only, never code or chats.</p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <form onSubmit={onCreate} className="sq-card">
        <label className="field">
          Create a squad
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Cohort or batch name" autoComplete="off" />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || name.trim().length < 2}>
          Create
        </button>
      </form>

      {newCode && (
        <p className="sq-invite" role="status">
          Squad created. Share this code with your cohort: <strong className="sq-code">{newCode}</strong>{' '}
          <button type="button" className="btn-text" onClick={() => void copy(newCode)}>
            {copied === newCode ? 'Copied' : 'Copy'}
          </button>
        </p>
      )}

      <h2 className="sq-h">Your squads</h2>
      {squads === null ? (
        <p className="faint">Loading…</p>
      ) : squads.length === 0 ? (
        <p className="faint">No squads yet. Create one above, then share its code with your cohort.</p>
      ) : (
        <ul className="sq-list">
          {squads.map((s) => (
            <li key={s.id}>
              <button type="button" className="sq-item mt-item" aria-pressed={s.id === selected} onClick={() => setSelected(s.id === selected ? null : s.id)}>
                <span className="sq-name">{s.name}</span>
                <span className="faint">
                  {s.members} {s.members === 1 ? 'member' : 'members'} · {s.solves7d} solved this week · {Math.round(s.unaidedShare * 100)}% on their own
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {current && (
        <section className="sq-card sq-board" aria-label={`${current.name} members`}>
          <div className="sq-board-head">
            <h2>{current.name}</h2>
            <span className="faint">
              Code <span className="sq-code">{current.code}</span>{' '}
              <button type="button" className="btn-text" onClick={() => void copy(current.code)}>
                {copied === current.code ? 'Copied' : 'Copy'}
              </button>
            </span>
          </div>
          <div className="mt-sort" role="group" aria-label="Sort members by">
            {SORTS.map(([k, label]) => (
              <button key={k} type="button" className="mt-chip" aria-pressed={sort === k} onClick={() => setSort(k)}>
                {label}
              </button>
            ))}
          </div>
          {members === null ? (
            <p className="faint">Loading…</p>
          ) : rows.length <= 1 ? (
            <p className="faint">Share the code with your cohort; their solves appear here.</p>
          ) : null}
          {members && rows.length > 0 && (
            <div className="sq-scroll">
              <table className="sq-table mt-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Name</th>
                    <th scope="col" className="num">Points</th>
                    <th scope="col" className="num">Week</th>
                    <th scope="col" className="num">Solved</th>
                    <th scope="col" className="num">On own</th>
                    <th scope="col" className="num">Dojo</th>
                    <th scope="col" className="num">LeetCode</th>
                    <th scope="col" className="num">HackerRank</th>
                    <th scope="col">Last active</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m, i) => (
                    <tr key={m.userId}>
                      <td>{i + 1}</td>
                      <td>{m.name}</td>
                      <td className="num">{pts(m.points)}</td>
                      <td className="num">{m.solves7d}</td>
                      <td className="num">{m.solved}</td>
                      <td className="num">{m.unaided}</td>
                      <td className="num">{m.bySite.dojo}</td>
                      <td className="num">{m.bySite.leetcode}</td>
                      <td className="num">{m.bySite.hackerrank}</td>
                      <td className="mt-last">
                        {lastActive(m.lastSolvedAt)}
                        {isInactive(m.lastSolvedAt) && <span className="mt-quiet"> · inactive 7+ days</span>}
                      </td>
                      <td>
                        {confirm === m.userId ? (
                          <span className="mt-confirm">
                            Remove {m.name}?{' '}
                            <button type="button" className="btn btn-danger solid" disabled={busy} onClick={() => onRemove(m.userId)}>
                              Yes
                            </button>{' '}
                            <button type="button" className="btn-text" onClick={() => setConfirm(null)}>
                              Keep
                            </button>
                          </span>
                        ) : (
                          <button type="button" className="btn-text" onClick={() => setConfirm(m.userId)}>
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-invites">
            <h3>Invite list</h3>
            <p className="faint">If the list is empty, anyone with the code can join. If it has emails, only those Google accounts can join.</p>
            <textarea
              aria-label="Invite list emails"
              value={inviteText}
              onChange={(e) => setInviteText(e.target.value)}
              placeholder="One email per line, or comma-separated"
              disabled={invites === null}
            />
            <div>
              <button type="button" className="btn btn-primary" disabled={busy || invites === null} onClick={onSaveInvites}>
                Save
              </button>{' '}
              <span className="faint">{parseEmails(inviteText).length} valid (max 200)</span>
            </div>
            {invites && invites.length > 0 && (
              <ul className="mt-invite-list">
                {invites.map((i) => (
                  <li key={i.email}>
                    <span>{i.email}</span>
                    <span className={i.joined ? '' : 'faint'}>{i.joined ? 'Joined' : 'Not joined yet'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
