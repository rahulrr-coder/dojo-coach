import { useState, type FormEvent } from 'react';
import { signIn, signUp } from '../api';

type Mode = 'signin' | 'create';

// Email + password, the same Supabase account as the extension. Enter submits the current mode;
// the second button switches to the other mode (Create account also asks for a display name).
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
    <section className="card narrow" aria-labelledby="signin-title">
      <h1 id="signin-title">{creating ? 'Create your account' : 'Sign in'}</h1>
      <form onSubmit={submit} className="form" noValidate>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        </label>
        <label>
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
        {creating && (
          <label>
            Display name
            <input type="text" autoComplete="nickname" maxLength={60} value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={busy} />
          </label>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="row">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
          </button>
          <button type="button" className="ghost" onClick={switchMode} disabled={busy}>
            {creating ? 'I already have an account' : 'Create account'}
          </button>
        </div>
      </form>
      <p className="muted small">
        Same account as the Dojo Coach extension. Only your name, skill level and solved problems are stored. Never your code.
      </p>
      <p className="muted small">Forgot it? Ask the team to reset it.</p>
    </section>
  );
}
