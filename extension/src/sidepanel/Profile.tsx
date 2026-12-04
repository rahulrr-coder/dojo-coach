import { useEffect, useState } from 'react';
import { CLOUD, loadRemoteSolved, signIn, signOut, signUp, type Session } from '../shared/auth';
import { LANGUAGE_LABELS, normalizeLanguage } from '../shared/language';
import { WEB_URL } from '../shared/config';
import { SKILL_BLURBS, SKILL_LABELS, SKILL_LEVELS, saveProfile, type Profile as ProfileData } from '../shared/profile';
import { SITE_LABELS, SITES } from '../shared/site';
import { loadSolvedRecords, solvedStats, type SolvedStats } from '../shared/solved';
import type { SkillLevel } from './api';

// Display name, skill level, problems solved per platform, sign in / sign out.
// Everything here is saved on this device; signing out keeps it (it is the student's own machine).
export function Profile({
  profile,
  session,
  onSkill,
  onBack,
}: {
  profile: ProfileData;
  session: Session | null;
  onSkill: (level: SkillLevel) => void;
  onBack: () => void;
}) {
  const [stats, setStats] = useState<SolvedStats | null>(null);
  const [name, setName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    // This device's solves plus the account's (another machine), counted once per problem.
    void Promise.all([loadSolvedRecords(), loadRemoteSolved()]).then(([local, remote]) => live && setStats(solvedStats(local, remote)));
    return () => {
      live = false;
    };
  }, [session?.userId]);
  const counts = stats?.counts;

  async function submit(e: React.FormEvent, create = false) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const s = await (create ? signUp : signIn)(email, password, name);
      await saveProfile({ displayName: s.displayName, email: s.email });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="coach profile">
      <button type="button" className="back" onClick={onBack} aria-label="Back">
        <span aria-hidden="true">←</span> Back
      </button>
      <h2 className="profile-title">Profile</h2>

      {session ? (
        <div className="profile-who">
          <span className="avatar" aria-hidden="true">{(session.displayName || session.email)[0].toUpperCase()}</span>
          <div>
            <p className="profile-name">{session.displayName || 'No display name'}</p>
            <p className="profile-email">{session.email}</p>
          </div>
        </div>
      ) : (
        <form className="profile-form" onSubmit={submit}>
          <label>
            Display name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="email" />
          </label>
          {CLOUD && (
            <label>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={72} autoComplete="current-password" />
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy || !email.trim() || (CLOUD && !password)}>
            Sign in
          </button>
          {CLOUD && (
            <button type="button" className="ghost" disabled={busy || !email.trim() || !password} onClick={(e) => void submit(e, true)}>
              Create account
            </button>
          )}
          <p className="profile-note">{CLOUD ? 'Only your name, skill level and solved problems sync. Never your code.' : 'Saved on this device.'}</p>
        </form>
      )}

      <p className="profile-label">Skill level</p>
      <div className="segmented" role="radiogroup" aria-label="Skill level">
        {SKILL_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={profile.skillLevel === level}
            className={profile.skillLevel === level ? 'seg on' : 'seg'}
            onClick={() => onSkill(level)}
          >
            {SKILL_LABELS[level]}
          </button>
        ))}
      </div>
      {profile.skillLevel && <p className="profile-note">{SKILL_BLURBS[profile.skillLevel]}</p>}

      <p className="profile-label">Problems solved</p>
      <p className="solved-counts">
        {SITES.map((site, i) => (
          <span key={site}>
            {i > 0 && ' · '}
            {SITE_LABELS[site]} <b>{counts ? counts[site] : 0}</b>
          </span>
        ))}
      </p>

      {stats && stats.languages.length > 0 && (
        <>
          <p className="profile-label">By language</p>
          <table className="lang-stats">
            <thead>
              <tr>
                <th scope="col">Language</th>
                <th scope="col">Solved</th>
                <th scope="col">On your own</th>
                <th scope="col">Hints / problem</th>
              </tr>
            </thead>
            <tbody>
              {stats.languages.map((l) => {
                const lang = normalizeLanguage(l.language);
                return (
                  <tr key={l.language}>
                    <th scope="row">{lang ? LANGUAGE_LABELS[lang] : l.language}</th>
                    <td>{l.solved}</td>
                    <td>{l.unaided}</td>
                    <td>{(l.hints / l.solved).toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      {session && (
        <>
          {WEB_URL && (
            <a className="web-link" href={WEB_URL} target="_blank" rel="noopener noreferrer">
              See your progress on the web
            </a>
          )}
          <button type="button" className="ghost" onClick={() => void signOut()}>
            Sign out
          </button>
          <p className="profile-note">{CLOUD ? 'Synced to your account.' : 'Saved on this device.'} Signing out keeps your progress here.</p>
        </>
      )}
    </section>
  );
}
