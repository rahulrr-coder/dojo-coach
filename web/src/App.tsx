import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type View = 'signin' | 'progress' | 'profile';

export default function App() {
  if (!supabase) return <MissingEnv />;
  return <Signed />;
}

function MissingEnv() {
  return (
    <main className="page">
      <p role="alert" className="setup">
        Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in web/.env
      </p>
    </main>
  );
}

function Signed() {
  // undefined = the first session read is still pending (no flash of the sign-in screen).
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    supabase!.auth.getSession().then(({ data }) => {
      if (live) setSession(data.session);
    });
    const { data } = supabase!.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  if (session === undefined)
    return (
      <main className="page">
        <p className="muted" aria-live="polite">
          Loading…
        </p>
      </main>
    );

  return (
    <main className="page">
      <h1>Dojo Coach</h1>
      <p className="muted">{session ? `Signed in as ${session.user.email}` : 'Signed out'}</p>
    </main>
  );
}
