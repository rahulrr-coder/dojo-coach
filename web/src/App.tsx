import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import SignIn from './views/SignIn';
import Progress from './views/Progress';
import Profile from './views/Profile';
import Landing from './views/Landing';
import Squads from './views/Squads';
import Mentors from './views/Mentors';
import { isKalviumEmail } from './api';

export type View = 'signin' | 'progress' | 'squads' | 'mentors' | 'profile';

export default function App() {
  if (!supabase) return <MissingEnv />;
  return <Shell />;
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

function Shell() {
  // undefined = the first session read is still pending (no flash of the sign-in screen).
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [view, setView] = useState<View>('progress');
  // Signed out: the landing page first, the sign-in form after "Sign in".
  const [outView, setOutView] = useState<'landing' | 'signin'>('landing');

  useEffect(() => {
    let live = true;
    supabase!.auth.getSession().then(({ data }) => {
      if (live) setSession(data.session);
    });
    const { data } = supabase!.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) {
        setView('progress'); // the next sign-in lands on progress again
        setOutView('landing');
      }
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // Signed out always shows sign-in; signing in lands on progress.
  const showMentors = isKalviumEmail(session?.user.email);
  const tabs: View[] = showMentors ? ['progress', 'squads', 'mentors', 'profile'] : ['progress', 'squads', 'profile'];
  const current: View = session ? (view === 'signin' || (view === 'mentors' && !showMentors) ? 'progress' : view) : 'signin';

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <button
            type="button"
            className="brand"
            aria-label="Dojo Coach home"
            onClick={() => {
              if (session) setView('progress');
              else setOutView('landing');
              window.scrollTo(0, 0);
            }}
          >
            <img src="/favicon.png" alt="" width={28} height={28} />
            <span>Dojo Coach</span>
          </button>
          {!session && session !== undefined && (
            <button type="button" className="btn-text top-signin" onClick={() => setOutView(outView === 'signin' ? 'landing' : 'signin')}>
              {outView === 'signin' ? 'About Dojo Coach' : 'Sign in'}
            </button>
          )}
          {session && (
            <nav aria-label="Pages" className="tabs" style={{ '--tab': tabs.indexOf(current), '--tabs': tabs.length } as React.CSSProperties}>
              <button type="button" aria-current={current === 'progress' ? 'page' : undefined} onClick={() => setView('progress')}>
                Progress
              </button>
              <button type="button" aria-current={current === 'squads' ? 'page' : undefined} onClick={() => setView('squads')}>
                Squads
              </button>
              {showMentors && (
                <button type="button" aria-current={current === 'mentors' ? 'page' : undefined} onClick={() => setView('mentors')}>
                  Mentors
                </button>
              )}
              <button type="button" aria-current={current === 'profile' ? 'page' : undefined} onClick={() => setView('profile')}>
                Profile
              </button>
              <span className="tab-line" aria-hidden="true" />
            </nav>
          )}
        </div>
      </header>
      <main className={!session && outView === 'landing' ? 'page page-wide' : 'page'}>
        {session === undefined ? (
          <p className="faint" aria-live="polite">
            Loading…
          </p>
        ) : (
          <div className="view" key={session ? current : outView}>
            {!session ? (
              outView === 'landing' ? (
                <Landing
                  onSignIn={() => {
                    setOutView('signin');
                    window.scrollTo(0, 0);
                  }}
                />
              ) : (
                <SignIn />
              )
            ) : current === 'profile' ? (
              <Profile session={session} />
            ) : current === 'mentors' ? (
              <Mentors email={session.user.email} />
            ) : current === 'squads' ? (
              <Squads userId={session.user.id} />
            ) : (
              <Progress />
            )}
          </div>
        )}
      </main>
    </>
  );
}
