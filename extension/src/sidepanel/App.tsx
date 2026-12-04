import { useEffect, useRef, useState } from 'react';
import { BUILD_ID, BUILD_LABEL } from '../shared/build';
import { Coach } from './Coach';
import { WinCard } from './WinCard';
import { failureSignature } from '../shared/nextStep';
import { allPassed, showWin } from '../shared/skill';
import { DEFAULT_DEMO_MODE, firstDelay, timeUntil } from '../shared/resolve';
import { useChallengeMemory } from './useMemory';
import { useResolve } from './useResolve';
import { ComparisonCard, DueCards } from './ResolveCards';
import type { ChallengeMemory } from '../shared/memory';
import type { DojoSnapshot, PanelMessage } from '../shared/messages';
import { LANGUAGE_LABELS, unsupportedLanguageNote } from '../shared/language';
import { isOverlay, sendLayout } from '../shared/layout';
import { HOST_SOURCE, type HostViewMessage, type WhoAmIMessage } from '../shared/messages';
import { TeachFooter } from './TeachFooter';
import { loadSolvedRecords, saveSolved } from '../shared/solved';
import { loadRemoteProfile, syncProfile, syncSolved } from '../shared/auth';
import { isSkillLevel } from '../shared/profile';
import { initialOf, SKILL_LABELS, type Profile as ProfileData } from '../shared/profile';
import { useProfile, useSession } from './useProfile';
import { SkillPicker } from './SkillPicker';
import { Profile } from './Profile';
import { Mark } from './Mark';
import { SkinContext, useApplySkin, writeSkinOverride } from './useSkin';
import { nextOverride, overrideLabel, type Skin, type SkinOverride } from '../shared/skins';
import { StartOver } from './StartOver';
import './styles.css';

type Status = 'loading' | 'ready' | 'not-connected';

export function App() {
  const [snapshot, setSnapshot] = useState<DojoSnapshot | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const activeTabId = useRef<number | null>(null);
  const memory = useChallengeMemory(status === 'ready' ? snapshot : null);
  // Cold re-solve is Dojo-only (v3): on other sites nothing is scheduled and nothing locks.
  const isDojo = (snapshot?.site ?? 'dojo') === 'dojo';
  const resolve = useResolve(status === 'ready' && isDojo ? snapshot : null, memory);
  const [busy, setBusy] = useState(false); // a coach request is in flight
  const [overlayClosed, setOverlayClosed] = useState(false); // overlay hidden: don't prefetch
  const [view, setViewState] = useState<'full' | 'pill'>('full');
  const [wide, setWide] = useState(false); // overlay: the student expanded the panel
  const [fresh, setFresh] = useState(0); // bumped by "Start over": remounts the coach empty
  const [screen, setScreen] = useState<'coach' | 'profile'>('coach');
  const [profile, updateProfile] = useProfile();
  const session = useSession();
  // One theme per site, picked from the page (the demo switcher can override it).
  const { skin, override } = useApplySkin(snapshot?.site);
  const sig = snapshot ? failureSignature(snapshot) : '';
  const pillSig = useRef('');
  const mainRef = useRef<HTMLElement | null>(null);
  const closedRef = useRef(false); // set synchronously, so a late size report can't reopen a closed frame

  const setView = (next: 'full' | 'pill') => {
    if (next === 'pill') pillSig.current = sig; // a new run after this moment reopens the panel
    setViewState(next);
    sendLayout(next);
  };
  const close = () => {
    closedRef.current = true;
    setViewState('full');
    setOverlayClosed(true);
    sendLayout('closed');
  };

  // Overlay only: the page tells us when it opens or closes the frame, and Esc minimises.
  useEffect(() => {
    if (!isOverlay()) return;
    const onHost = (e: MessageEvent) => {
      const d = e.data as Partial<HostViewMessage> | null;
      if (e.source !== window.parent || d?.source !== HOST_SOURCE || d.type !== 'VIEW') return;
      setViewState('full'); // opened or closed from outside: always start from the full view
      closedRef.current = d.view === 'closed';
      setOverlayClosed(d.view === 'closed');
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView('pill');
    };
    window.addEventListener('message', onHost);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onHost);
      window.removeEventListener('keydown', onKey);
    };
  });

  // Overlay only: report the content height so the frame hugs it (no empty half-panel).
  useEffect(() => {
    if (!isOverlay() || view !== 'full' || overlayClosed) return;
    const el = mainRef.current;
    if (!el) return;
    const report = () => {
      if (!closedRef.current) sendLayout('full', Math.ceil(el.getBoundingClientRect().height), wide);
    };
    const ro = new ResizeObserver(report);
    ro.observe(el);
    report();
    return () => ro.disconnect();
  }, [view, status, overlayClosed, wide]);

  // Keep a local record of the solve (dc:solved:<id>), written once per problem.
  // Signed in: the new solve goes to the account right after it is saved.
  useEffect(() => {
    if (!memory?.solvedAt) return;
    void saveSolved(memory).then(() => (session ? loadSolvedRecords().then(syncSolved) : undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memory?.id, memory?.solvedAt]);

  // Signed in: keep the cloud copy in step. Only the profile and the reduced solve records go through
  // auth.ts (a no-op stub tonight), never code, hints or replies (hard rule 3).
  // On sign-in: take the account's saved skill level and name (same student, another machine), else
  // push this device's profile; then upload this device's solves.
  const profileReady = !!profile;
  useEffect(() => {
    if (!session || !profileReady) return;
    void (async () => {
      const remote = await loadRemoteProfile();
      if (remote && isSkillLevel(remote.skillLevel))
        await updateProfile({ skillLevel: remote.skillLevel, ...(remote.displayName ? { displayName: remote.displayName } : {}) });
      else if (profile) await syncProfile(profile);
      await syncSolved(await loadSolvedRecords());
    })();
  }, [session?.userId, profileReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // Later profile changes (skill level in the profile screen) while signed in.
  useEffect(() => {
    if (session && profile) void syncProfile(profile);
  }, [profile?.skillLevel, profile?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the student fixes their code, a new test run brings the panel back by itself.
  useEffect(() => {
    if (view === 'pill' && sig !== pillSig.current) {
      setViewState('full');
      sendLayout('full');
    }
  }, [view, sig]);

  useEffect(() => {
    // Ask the active tab's content script for its current state.
    async function loadActiveTab() {
      // In the overlay, "the tab" is the one this iframe lives in, not the active one.
      let tabId: number | undefined;
      if (isOverlay()) {
        tabId = ((await chrome.runtime.sendMessage({ type: 'WHO_AM_I' } satisfies WhoAmIMessage)) as number | null) ?? undefined;
      } else {
        tabId = (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
      }
      activeTabId.current = tabId ?? null;
      if (tabId === undefined) {
        setSnapshot(null);
        setStatus('not-connected');
        return;
      }
      try {
        const res = (await chrome.tabs.sendMessage(tabId, {
          type: 'DOJO_GET_SNAPSHOT',
        } satisfies PanelMessage)) as DojoSnapshot | null;
        setSnapshot(res);
        setStatus(res ? 'ready' : 'not-connected');
      } catch {
        // No content script in this tab (e.g. it was open before the extension loaded).
        setSnapshot(null);
        setStatus('not-connected');
      }
    }

    // Live updates pushed by the content script; ignore other tabs.
    function onMessage(msg: PanelMessage, sender: chrome.runtime.MessageSender) {
      if (msg?.type === 'DOJO_SNAPSHOT' && sender.tab?.id === activeTabId.current) {
        setSnapshot(msg.snapshot);
        setStatus('ready');
      }
    }

    const onActivated = () => void loadActiveTab();
    chrome.runtime.onMessage.addListener(onMessage);
    if (!isOverlay()) chrome.tabs.onActivated.addListener(onActivated);
    void loadActiveTab();
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      chrome.tabs.onActivated.removeListener(onActivated);
    };
  }, []);

  const overlay = isOverlay();
  if (view === 'pill' && overlay) {
    return (
      <div className="turn-pill">
        <Mark size={28} />
        <div className="turn-text">
          <strong>Your turn</strong>
          <span>Fix it, then Run Tests. I'm watching.</span>
        </div>
        <button type="button" className="primary" onClick={() => setView('full')}>
          Open
        </button>
      </div>
    );
  }

  const ready = status === 'ready' && snapshot;
  const win =
    !!ready && snapshot.languageSupported !== false && showWin(snapshot.testResult, memory) && resolve.current?.status !== 'passed';
  const resolveNote =
    isDojo && memory && memory.maxLevelUsed >= 2 && !resolve.current
      ? `This one comes back in ${timeUntil(firstDelay(DEFAULT_DEMO_MODE))} for a cold re-solve, to see if it stuck.`
      : '';

  return (
    <SkinContext.Provider value={skin}>
    <main ref={mainRef}>
      {view === 'pill' && (
        <div className="turn-banner">
          <span>
            <strong>Your turn.</strong> Fix it, then Run Tests. I'm watching.
          </span>
          <button type="button" className="link" onClick={() => setView('full')}>
            Open
          </button>
        </div>
      )}
      <div className={busy ? 'hairline busy' : 'hairline'} aria-hidden="true" />
      <Header snapshot={status === 'ready' ? snapshot : null} memory={status === 'ready' ? memory : null}
        profile={profile}
        skin={skin}
        override={override}
        onProfile={() => setScreen((s) => (s === 'profile' ? 'coach' : 'profile'))}
        onMinimise={() => setView('pill')}
        wide={wide}
        onToggleWide={() => setWide((w) => !w)}
        onClose={close}
      />
      {profile && !profile.skillLevel && <SkillPicker onPick={(skillLevel) => void updateProfile({ skillLevel })} />}
      {profile && profile.skillLevel && screen === 'profile' && (
        <Profile profile={profile} session={session} onSkill={(skillLevel) => void updateProfile({ skillLevel })} onBack={() => setScreen('coach')} />
      )}
      {profile && profile.skillLevel && screen === 'coach' && (
        <>
      {status === 'loading' && <p className="muted">Connecting to the Dojo tab…</p>}
      {status === 'not-connected' && (
        <p className="muted">
          Open a Dojo challenge in this tab. If one is already open, reload the page once so
          Dojo Coach can read it.
        </p>
      )}
      {status === 'ready' && snapshot && snapshot.build !== BUILD_ID && (
        <p className="warning">
          This Dojo tab is still running an older Dojo Coach build, so results may be wrong.
          Reload the Dojo page once to use {BUILD_LABEL}.
        </p>
      )}
      {isDojo && <DueCards items={resolve.dueOthers} />}
      {ready && resolve.current && <ComparisonCard record={resolve.current} now={resolve.now} />}
      {ready && snapshot.languageSupported === false && <p className="notice">{unsupportedLanguageNote(skin.name)}</p>}
      {ready && !win && snapshot.languageSupported !== false && (
        <Coach
          key={`${snapshot.challengeKey}#${fresh}`}
          snapshot={snapshot}
          memory={memory}
          locked={resolve.locked}
          onBusy={setBusy}
          prefetchOk={!overlayClosed}
          onYourTurn={() => setView('pill')}
          skillLevel={profile?.skillLevel ?? undefined}
          onOpenProfile={() => setScreen('profile')}
        />
      )}
      {ready && win && memory && snapshot.testResult && (
        <>
          <WinCard
            result={snapshot.testResult}
            memory={memory}
            resolveNote={resolveNote}
            challengeKey={snapshot.challengeKey}
            signedIn={!!session}
            onSignIn={() => setScreen('profile')}
          />
          <TeachFooter snapshot={snapshot} memory={memory} locked={resolve.locked} resetKey={snapshot.challengeKey} />
        </>
      )}
      {ready && snapshot.challengeKey && (
        <StartOver key={snapshot.challengeKey} id={snapshot.challengeKey} onDone={() => setFresh((n) => n + 1)} />
      )}
        </>
      )}
    </main>
    </SkinContext.Provider>
  );
}

function Header({
  snapshot,
  memory,
  profile,
  skin,
  override,
  onProfile,
  onMinimise,
  onClose,
  wide,
  onToggleWide,
}: {
  snapshot: DojoSnapshot | null;
  memory: ChallengeMemory | null;
  profile: ProfileData | null;
  skin: Skin;
  override: SkinOverride;
  onProfile: () => void;
  onMinimise: () => void;
  onClose: () => void;
  wide: boolean;
  onToggleWide: () => void;
}) {
  const challenge = snapshot?.challenge ?? null;
  // title is "Challenge #N: <first sentence>"; the label is shown separately.
  const summary = challenge ? challenge.title.replace(challenge.label, '').replace(/^[\s:.-]+/, '') : '';
  return (
    <header className="header">
      <div className="header-top">
        <h1 className="brand">
          <Mark size={22} />
          {skin.name}
        </h1>
        <div className="header-status">
          {DEFAULT_DEMO_MODE && (
            <button
              type="button"
              className="skin-chip"
              title="Demo: cycle the skin (Dojo, LeetCode, HackerRank, Auto)"
              onClick={() => void writeSkinOverride(nextOverride(override))}
            >
              {overrideLabel(override)} ▾
            </button>
          )}
          {snapshot && <TestChip snapshot={snapshot} />}
          <button
            type="button"
            className="win-btn profile-btn"
            aria-label="Profile"
            title={profile?.skillLevel ? `Profile · ${SKILL_LABELS[profile.skillLevel]}` : 'Profile'}
            onClick={onProfile}
          >
            {profile && initialOf(profile) ? (
              <span aria-hidden="true">{initialOf(profile)}</span>
            ) : (
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <circle cx="8" cy="5.5" r="2.6" />
                <path d="M2.8 14c.6-2.6 2.6-4 5.2-4s4.6 1.4 5.2 4" />
              </svg>
            )}
          </button>
          {isOverlay() && (
            <>
              <button
                type="button"
                className="win-btn"
                aria-label={wide ? 'Make smaller' : 'Expand'}
                title={wide ? 'Make smaller' : 'Expand'}
                aria-pressed={wide}
                onClick={onToggleWide}
              >
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  {wide ? <path d="M6.5 2.5v4h-4M9.5 13.5v-4h4M6.5 6.5 2 2M9.5 9.5 14 14" /> : <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" />}
                </svg>
              </button>
              <button type="button" className="win-btn" aria-label="Minimise" title="Minimise" onClick={onMinimise}>
                –
              </button>
              <button type="button" className="win-btn" aria-label="Close" title="Close" onClick={onClose}>
                ×
              </button>
            </>
          )}
        </div>
      </div>
      {challenge && !isOverlay() && (
        <div className="challenge-line">
          <span className="challenge-label">{challenge.label}</span>
          {summary && (
            <span className="challenge-summary" title={summary}>
              {summary}
            </span>
          )}
          {snapshot!.languageSupported !== false && <span className="pill">{LANGUAGE_LABELS[snapshot!.language]}</span>}
        </div>
      )}
    </header>
  );
}

function TestChip({ snapshot }: { snapshot: DojoSnapshot }) {
  const result = snapshot.testResult;
  if (!result) return <span className="chip chip-none">Not run</span>;
  const solved = allPassed(result);
  return (
    <span className={solved ? 'chip chip-pass' : 'chip chip-fail'} title={result.checksFailed ? 'Tests pass, but a required check failed' : 'Tests passed'}>
      {result.passed}/{result.total}{result.checksFailed ? ' ✕' : ''}
    </span>
  );
}
