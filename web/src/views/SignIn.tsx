import { useState, type FormEvent } from 'react';
import { signIn, signInWithGoogle, signUp } from '../api';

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

  async function google() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle(); // the page leaves for Google here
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
      <div className="signin-side" aria-hidden="true">
        <h2>Every solve, on your own, adds a strip.</h2>
        <p className="muted">Your belt follows you from the extension to this page. Gold for problems you solved alone, coral for the ones that took hints.</p>
        <div className="belt">
          {[0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0].map((h, i) => (
            <span key={i} className={`knot ${h ? 'helped' : 'own'}`} style={{ '--i': i } as React.CSSProperties} />
          ))}
        </div>
      </div>
      <div className="signin-inner panel">
        <h1 id="signin-title">{creating ? 'Start your record' : 'Welcome back'}</h1>
        <p className="lede muted">
          {creating ? 'One account for the extension and this page.' : 'Sign in with the account you use in the Dojo Coach extension.'}
        </p>
        <button type="button" className="btn btn-google" onClick={() => void google()} disabled={busy}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
            <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6.1z" />
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
          </svg>
          Continue with Google
        </button>
        <p className="divider small faint">or with email</p>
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
