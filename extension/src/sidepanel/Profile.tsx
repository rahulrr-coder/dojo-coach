import { useEffect, useState } from 'react';
import { signIn, signOut, type Session } from '../shared/auth';
import { SKILL_BLURBS, SKILL_LABELS, SKILL_LEVELS, saveProfile, type Profile as ProfileData } from '../shared/profile';
import { SITE_LABELS, SITES } from '../shared/site';
import { solvedCounts, type SolvedCounts } from '../shared/solved';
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
  const [counts, setCounts] = useState<SolvedCounts | null>(null);
  const [name, setName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void solvedCounts().then((c) => live && setCounts(c));
    return () => {
      live = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const s = await signIn(email, name);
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
          {error && <p className="error">{error}</p>}
          <button type="submit" className="primary" disabled={busy || !email.trim()}>
            Sign in
          </button>
          <p className="profile-note">Saved on this device.</p>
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

      {session && (
        <>
          <button type="button" className="ghost" onClick={() => void signOut()}>
            Sign out
          </button>
          <p className="profile-note">Saved on this device. Signing out keeps your progress here.</p>
        </>
      )}
    </section>
  );
}
