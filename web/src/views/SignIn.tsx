import { useState, type FormEvent } from 'react';
import { signIn, signUp } from '../api';

type Mode = 'signin' | 'create';

// Email + password, the same Supabase account as the extension. Enter submits the current mode;
// the text button switches to the other mode (Create account also asks for a display name).
export default function SignIn() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'create') await signUp(email, password, displayName);
      else await signIn(email, password);
      // App switches to the progress view through onAuthStateChange.
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(mode === 'signin' ? 'create' : 'signin');
    setError('');
  }

  const creating = mode === 'create';
  return (
    <section className="signin" aria-labelledby="signin-title">
      <div className="signin-inner">
        <h1 id="signin-title">{creating ? 'Start your record' : 'Welcome back'}</h1>
        <p className="lede muted">
          {creating ? 'One account for the extension and this page.' : 'Sign in with the account you use in the Dojo Coach extension.'}
        </p>
        <form onSubmit={submit} className="form" noValidate>
          <div className={`reveal${creating ? ' open' : ''}`} aria-hidden={!creating}>
            <div>
              <label className="field">
                Display name
                <input
                  type="text"
                  autoComplete="nickname"
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={busy}
                  tabIndex={creating ? 0 : -1}
                />
              </label>
            </div>
          </div>
          <label className="field">
            Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={6}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (creating ? 'Creating account…' : 'Signing in…') : creating ? 'Create account' : 'Sign in'}
            </button>
            <button type="button" className="btn-text" onClick={switchMode} disabled={busy}>
              {creating ? 'I already have an account' : 'Create an account'}
            </button>
          </div>
        </form>
        <div className="signin-note small faint">
          <p>Only your name, skill level and solved problems are stored. Never your code.</p>
          <p>Forgot your password? Ask the team to reset it.</p>
        </div>
      </div>
    </section>
  );
}
