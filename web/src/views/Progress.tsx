import { useEffect, useMemo, useState } from 'react';
import { loadSolved, type SolvedRow } from '../api';
import { summarise } from '../lib/stats';
import { SITES, SITE_LABELS, formatDuration, languageLabel, normalizeLanguage, relativeDate, siteLabel } from '../lib/format';

const PAGE = 20;
const BELT_MAX = 80; // ponytail: the belt shows the latest 80 solves; group them by week if students go far past that
const one = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const langKey = (raw: string) => normalizeLanguage(raw) ?? raw.trim();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Counts up to `target` once (about 0.7 s); jumps straight there when motion is reduced.
function useCountUp(target: number): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || target === 0) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

// One strip per solve, oldest on the left: gold = on your own, red = with hints.
function Belt({ rows }: { rows: SolvedRow[] }) {
  const latest = rows.slice(0, BELT_MAX).reverse();
  const own = rows.filter((r) => r.unaided).length;
  return (
    <div className="belt" role="img" aria-label={`${plural(rows.length, 'solve')}: ${own} on your own, ${rows.length - own} with hints`}>
      {latest.map((r, i) => (
        <span key={`${r.site}|${r.problemId}`} className={`knot ${r.unaided ? 'own' : 'helped'}`} style={{ '--i': i } as React.CSSProperties} />
      ))}
    </div>
  );
}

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
  const total = useCountUp(summary.total);

  if (error)
    return (
      <section className="empty">
        <h1>Couldn't load your progress</h1>
        <p role="alert" className="error" style={{ margin: '12px 0 20px' }}>
          {error}
        </p>
        <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </section>
    );

  if (rows === null)
    return (
      <div aria-busy="true" aria-label="Loading your progress">
        <div className="skeleton" style={{ height: 48, width: '70%', marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 20, width: '45%', marginBottom: 28 }} />
        <div className="skeleton" style={{ height: 30 }} />
      </div>
    );

  if (rows.length === 0)
    return (
      <section className="empty">
        <h1>Your belt starts here</h1>
        <div className="belt empty-belt">No solves yet</div>
        <p className="muted">Solve a problem with the Dojo Coach extension open and it appears here, one strip per problem.</p>
      </section>
    );

  return (
    <div className="progress-layout">
      <section className="hero" aria-labelledby="progress-title">
        <h1 id="progress-title">
          <span className="num">{total}</span> {summary.total === 1 ? 'problem' : 'problems'}{' '}
          <span className="solved-word">solved</span>
        </h1>
        <p className="lede muted">
          {summary.unaidedTotal} on your own, {summary.total - summary.unaidedTotal} with hints.
        </p>
        <Belt rows={rows} />
        <div className="legend">
          <span>
            <i className="swatch own" aria-hidden="true" /> On your own
          </span>
          <span>
            <i className="swatch helped" aria-hidden="true" /> With hints
          </span>
          {rows.length > BELT_MAX && <span className="faint">Latest {BELT_MAX} shown</span>}
        </div>
        <div className="sites">
          {SITES.map((s) => (
            <div className="site" key={s} data-site={s}>
              <span className="site-num">{summary.counts[s]}</span>
              <span className="site-name">{SITE_LABELS[s]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section progress-langs" aria-labelledby="lang-title">
        <div className="section-head">
          <h2 id="lang-title">By language</h2>
        </div>
        <ul className="langs">
          {summary.languages.map((l) => {
            const ownPct = (l.unaided / l.solved) * 100;
            return (
              <li className="lang" key={l.language}>
                <span className="lang-name">{languageLabel(l.language)}</span>
                <span className="lang-bar" aria-hidden="true">
                  <i className="own" style={{ width: `${ownPct}%` }} />
                  <i className="helped" style={{ width: `${100 - ownPct}%` }} />
                </span>
                <span className="lang-total">{l.solved}</span>
                <span className="lang-detail">
                  {l.unaided} on your own, {one(l.hintsPerProblem)} hints per problem, deepest hint {one(l.avgMaxLevel)} on average
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="section progress-recent" aria-labelledby="recent-title">
        <div className="section-head">
          <h2 id="recent-title">Recent solves</h2>
        </div>
        <div className="filters">
          <label className="field">
            Site
            <select
              value={site}
              onChange={(e) => {
                setSite(e.target.value);
                setShown(PAGE);
              }}
            >
              <option value="all">All sites</option>
              {SITES.map((s) => (
                <option key={s} value={s}>
                  {SITE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Language
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setShown(PAGE);
              }}
            >
              <option value="all">All languages</option>
              {summary.languages.map((l) => (
                <option key={l.language} value={l.language}>
                  {languageLabel(l.language)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {filtered.length === 0 ? (
          <p className="muted" style={{ marginTop: 20 }}>
            No solves match these filters.
          </p>
        ) : (
          <ul className="solves">
            {filtered.slice(0, shown).map((r) => (
              <li className="solve" key={`${r.site}|${r.problemId}`}>
                <span className={`solve-dot ${r.unaided ? 'own' : 'helped'}`} aria-hidden="true" />
                <span className="solve-title">{r.title}</span>
                <span className={`solve-help${r.unaided ? ' own' : ''}`}>{r.unaided ? 'On your own' : plural(r.hintsUsed, 'hint')}</span>
                <span className="solve-meta">
                  <span>{siteLabel(r.site)}</span>
                  <span>{languageLabel(r.language)}</span>
                  <time dateTime={r.solvedAt.toISOString()} title={r.solvedAt.toLocaleString()}>
                    {relativeDate(r.solvedAt)}
                  </time>
                  {r.timeToSolveMs > 0 && <span>took {formatDuration(r.timeToSolveMs)}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {filtered.length > shown && (
          <button type="button" className="btn btn-quiet" onClick={() => setShown((n) => n + PAGE)}>
            Show {Math.min(PAGE, filtered.length - shown)} more
          </button>
        )}
      </section>
    </div>
  );
}
