import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { deleteMyProgress, loadProfile, saveProfile, signOut } from '../api';
import { SKILL_BLURBS, SKILL_LABELS, SKILL_LEVELS, type SkillLevel } from '../lib/format';

// profiles.display_name, else the auth user's metadata, else the part of the email before '@'.
function fallbackName(session: Session): string {
  const m = session.user.user_metadata ?? {};
  const meta = [m.display_name, m.full_name, m.name].find((v) => typeof v === 'string' && v.trim());
  if (typeof meta === 'string') return meta.trim();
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
      <section className="empty">
        <h1>Couldn't load your profile</h1>
        <p role="alert" className="error" style={{ margin: '12px 0 20px' }}>
          {loadError}
        </p>
        <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>
          Try again
        </button>
      </section>
    );

  const busy = !loaded || saving;
  const pick = skillLevel ? SKILL_LEVELS.indexOf(skillLevel) : 0;
  return (
    <div className="profile" aria-busy={!loaded}>
      <div className="who">
        <span className="avatar" aria-hidden="true">
          {(loaded && displayName ? displayName : session.user.email ?? '?').trim().charAt(0).toUpperCase()}
        </span>
        <h1>{loaded && displayName ? displayName : 'Your profile'}</h1>
      </div>
      <p className="lede muted">{session.user.email}</p>

      <form onSubmit={save} className="form panel">
        <label className="field">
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
          <legend>How the coach talks to you</legend>
          <div className="skill-track" data-none={skillLevel === null} style={{ '--pick': pick } as React.CSSProperties}>
            <span className="skill-thumb" aria-hidden="true" />
            {SKILL_LEVELS.map((level) => (
              <label key={level} className="skill-opt">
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
                {SKILL_LABELS[level]}
              </label>
            ))}
          </div>
          <p className="skill-blurb" aria-live="polite">
            {skillLevel ? SKILL_BLURBS[skillLevel] : 'Pick one. The extension uses it the next time you open its panel.'}
          </p>
        </fieldset>
        {saveError && (
          <p role="alert" className="error">
            {saveError}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <button type="button" className="btn-text" onClick={leave} style={{ marginLeft: 'auto' }}>
            Sign out
          </button>
        </div>
        {saved && (
          <p className="ok" role="status">
            Changes saved. The extension picks them up next time you open it.
          </p>
        )}
        {signOutError && (
          <p role="alert" className="error">
            {signOutError}
          </p>
        )}
      </form>

      <section className="danger-zone" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete my progress</h2>
        <p className="muted small">
          Removes your solved problems and profile from your account. Your sign-in stays; to delete it too, ask the team.
        </p>
        {!confirming && (
          <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
            Delete my progress
          </button>
        )}
        <div className={`confirm-wrap${confirming ? ' open' : ''}`} aria-hidden={!confirming}>
          <div>
            {confirming && (
              <div className="confirm">
                <p className="small">
                  This can't be undone. If the extension is still signed in on any computer, it uploads that computer's solves again
                  the next time you open it, so sign out of the extension first.
                </p>
                <div className="actions">
                  <button type="button" className="btn btn-danger solid" onClick={remove} disabled={deleting}>
                    {deleting ? 'Deleting…' : 'Delete my progress'}
                  </button>
                  <button type="button" className="btn-text" onClick={() => setConfirming(false)} disabled={deleting}>
                    Keep it
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        {deleteMsg && (
          <p role={deleteMsg.ok ? 'status' : 'alert'} className={deleteMsg.ok ? 'ok' : 'error'} style={{ marginTop: 16 }}>
            {deleteMsg.ok ? 'Progress deleted.' : deleteMsg.text}
          </p>
        )}
      </section>
    </div>
  );
}
