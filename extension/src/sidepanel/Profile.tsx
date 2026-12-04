import { useEffect, useState } from 'react';
import { CLOUD, loadRemoteSolved, signIn, signInWithGoogle, signOut, signUp, type Session } from '../shared/auth';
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

  async function google() {
    setBusy(true);
    setError('');
    try {
      const s = await signInWithGoogle();
      await saveProfile({ displayName: s.displayName, email: s.email });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in with Google.');
    } finally {
      setBusy(false);
    }
  }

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
          {CLOUD && (
            <>
              <button type="button" className="google-btn" onClick={() => void google()} disabled={busy}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
                  <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6.1z" />
                  <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
                </svg>
                Continue with Google
              </button>
              <p className="or">or with email</p>
            </>
          )}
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
