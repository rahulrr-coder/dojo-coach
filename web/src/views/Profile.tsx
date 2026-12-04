import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { deleteMyProgress, loadProfile, saveProfile, signOut } from '../api';
import { SKILL_BLURBS, SKILL_LABELS, SKILL_LEVELS, type SkillLevel } from '../lib/format';

// profiles.display_name, else the auth user's metadata, else the part of the email before '@'.
function fallbackName(session: Session): string {
  const meta = session.user.user_metadata?.display_name;
  if (typeof meta === 'string' && meta.trim()) return meta.trim();
  return (session.user.email ?? '').split('@')[0];
}

export default function Profile({ session }: { session: Session }) {
  const userId = session.user.id;
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    let live = true;
    setLoaded(false);
    setLoadError('');
    loadProfile(userId)
      .then((p) => {
        if (!live) return;
        setDisplayName(p?.displayName || fallbackName(session));
        setSkillLevel(p?.skillLevel ?? null);
        setLoaded(true);
      })
      .catch((e: Error) => live && setLoadError(e.message));
    return () => {
      live = false;
    };
    // Not on `session`: a token refresh gives a new object and would wipe unsaved edits.
  }, [userId, attempt]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      const p = await saveProfile(userId, { displayName, skillLevel });
      setDisplayName(p.displayName);
      setSaved(true);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    setDeleteMsg(null);
    try {
      await deleteMyProgress(userId);
      setConfirming(false);
      setDeleteMsg({ ok: true, text: 'Your progress and profile were deleted.' });
      setSaved(false);
      setAttempt((n) => n + 1);
    } catch (err) {
      setDeleteMsg({ ok: false, text: (err as Error).message });
    } finally {
      setDeleting(false);
    }
  }

  async function leave() {
    setSignOutError('');
    try {
      await signOut();
    } catch (err) {
      setSignOutError((err as Error).message);
    }
  }

  if (loadError)
    return (
      <section className="card">
        <p role="alert" className="error">
          {loadError}
        </p>
        <button type="button" className="ghost" onClick={() => setAttempt((n) => n + 1)}>
          Retry
        </button>
      </section>
    );

  const busy = !loaded || saving;
  return (
    <div aria-busy={!loaded}>
      <h1>Your profile</h1>
      <section className="card">
        <form onSubmit={save} className="form">
          <label>
            Email
            <input type="email" value={session.user.email ?? ''} readOnly />
          </label>
          <label>
            Display name
            <input
              type="text"
              autoComplete="nickname"
              maxLength={60}
              required
              value={loaded ? displayName : ''}
              placeholder={loaded ? '' : 'Loading…'}
              onChange={(e) => {
                setDisplayName(e.target.value);
                setSaved(false);
              }}
              disabled={busy}
            />
          </label>
          <fieldset className="skills" disabled={busy}>
            <legend>Skill level</legend>
            {SKILL_LEVELS.map((level) => (
              <label key={level} className={`skill${skillLevel === level ? ' on' : ''}`}>
                <input
                  type="radio"
                  name="skill"
                  value={level}
                  checked={skillLevel === level}
                  onChange={() => {
                    setSkillLevel(level);
                    setSaved(false);
                  }}
                />
                <span className="skill-name">{SKILL_LABELS[level]}</span>
                <span className="skill-blurb muted small">{SKILL_BLURBS[level]}</span>
              </label>
            ))}
          </fieldset>
          <p className="muted small">The extension uses this skill level the next time you open its panel.</p>
          {saveError && (
            <p role="alert" className="error">
              {saveError}
            </p>
          )}
          <div className="row">
            <button type="submit" className="primary" disabled={busy}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && (
              <span className="ok" role="status">
                Saved
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="card" aria-labelledby="account-title">
        <h2 id="account-title">Account</h2>
        <div className="row">
          <button type="button" className="ghost" onClick={leave}>
            Sign out
          </button>
        </div>
        {signOutError && (
          <p role="alert" className="error">
            {signOutError}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete my progress</h2>
        {!confirming ? (
          <button type="button" className="danger" onClick={() => setConfirming(true)}>
            Delete my progress
          </button>
        ) : (
          <div className="confirm">
            <p>This removes your solved problems and profile from your account. Your code was never stored. This can't be undone. If you're still signed in to the extension on another computer, it uploads that computer's solves again the next time you open it, so sign out there first.</p>
            <div className="row">
              <button type="button" className="danger" onClick={remove} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
              <button type="button" className="ghost" onClick={() => setConfirming(false)} disabled={deleting}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {deleteMsg && (
          <p role={deleteMsg.ok ? 'status' : 'alert'} className={deleteMsg.ok ? 'ok' : 'error'}>
            {deleteMsg.text}
          </p>
        )}
        <p className="muted small">
          This keeps your sign-in account itself. To delete the account completely, ask the team: it can't be done from a browser.
        </p>
      </section>
    </div>
  );
}
