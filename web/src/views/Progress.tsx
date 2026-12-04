import { useEffect, useMemo, useState } from 'react';
import { loadSolved, type SolvedRow } from '../api';
import { summarise } from '../lib/stats';
import { SITES, SITE_LABELS, formatDuration, languageLabel, normalizeLanguage, relativeDate, siteLabel } from '../lib/format';

const PAGE = 20;
const one = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const langKey = (raw: string) => normalizeLanguage(raw) ?? raw.trim();

export default function Progress() {
  const [rows, setRows] = useState<SolvedRow[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [site, setSite] = useState('all');
  const [language, setLanguage] = useState('all');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    setError('');
    setRows(null);
    loadSolved()
      .then((r) => live && setRows(r))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [attempt]);

  const summary = useMemo(() => summarise(rows ?? []), [rows]);
  const filtered = useMemo(
    () => (rows ?? []).filter((r) => (site === 'all' || r.site === site) && (language === 'all' || langKey(r.language) === language)),
    [rows, site, language],
  );

  if (error)
    return (
      <section className="card">
        <p role="alert" className="error">
          {error}
        </p>
        <button type="button" className="ghost" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </section>
    );

  const loading = rows === null;
  if (!loading && rows.length === 0)
    return (
      <section className="card empty">
        <h1>Your progress</h1>
        <p className="muted">No solved problems yet. Solve one with the extension open and it shows up here.</p>
      </section>
    );

  return (
    <div aria-busy={loading}>
      <h1>Your progress</h1>
      <div className="tiles">
        {SITES.map((s) => (
          <div className="tile" key={s}>
            <span className="tile-label">{SITE_LABELS[s]}</span>
            <span className="tile-num">{loading ? '–' : summary.counts[s]}</span>
          </div>
        ))}
      </div>
      <p className="muted summary-line">
        {loading ? 'Loading your solves…' : `${summary.total} solved, ${summary.unaidedTotal} on your own`}
      </p>

      <section className="card" aria-labelledby="lang-title">
        <h2 id="lang-title">By language</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Language</th>
                <th scope="col">Solved</th>
                <th scope="col">On your own</th>
                <th scope="col">Hints per problem</th>
                <th scope="col">Deepest hint (avg)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="muted">
                    Loading…
                  </td>
                </tr>
              ) : (
                summary.languages.map((l) => (
                  <tr key={l.language}>
                    <th scope="row">{languageLabel(l.language)}</th>
                    <td>{l.solved}</td>
                    <td>{l.unaided}</td>
                    <td>{one(l.hintsPerProblem)}</td>
                    <td>{one(l.avgMaxLevel)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="recent-title">
        <h2 id="recent-title">Recent solves</h2>
        <div className="row filters">
          <label>
            Site
            <select
              value={site}
              onChange={(e) => {
                setSite(e.target.value);
                setShown(PAGE);
              }}
            >
              <option value="all">All</option>
              {SITES.map((s) => (
                <option key={s} value={s}>
                  {SITE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setShown(PAGE);
              }}
            >
              <option value="all">All</option>
              {summary.languages.map((l) => (
                <option key={l.language} value={l.language}>
                  {languageLabel(l.language)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {loading ? (
          <p className="muted">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="muted">No solves match these filters.</p>
        ) : (
          <ul className="solves">
            {filtered.slice(0, shown).map((r) => (
              <li key={`${r.site}|${r.problemId}`}>
                <div className="solve-title">{r.title}</div>
                <div className="solve-meta muted small">
                  <span>{siteLabel(r.site)}</span>
                  <span>{languageLabel(r.language)}</span>
                  <time dateTime={r.solvedAt.toISOString()} title={r.solvedAt.toLocaleString()}>
                    {relativeDate(r.solvedAt)}
                  </time>
                  {r.timeToSolveMs > 0 && <span>took {formatDuration(r.timeToSolveMs)}</span>}
                </div>
                {r.unaided ? (
                  <span className="badge">On your own</span>
                ) : (
                  <span className="hints small">{r.hintsUsed === 1 ? '1 hint' : `${r.hintsUsed} hints`}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {!loading && filtered.length > shown && (
          <button type="button" className="ghost" onClick={() => setShown((n) => n + PAGE)}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
}
