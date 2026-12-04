import { useCallback, useEffect, useState } from 'react';
import { getSession, onAuthChange, type Session } from '../shared/auth';
import { loadProfile, normaliseProfile, PROFILE_KEY, saveProfile, type Profile } from '../shared/profile';

// The saved profile (null until loaded) and a way to change it. Follows changes made elsewhere,
// e.g. the same panel open in another tab.
export function useProfile(): [Profile | null, (patch: Partial<Profile>) => Promise<void>] {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    let live = true;
    void loadProfile().then((p) => live && setProfile(p));
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && changes[PROFILE_KEY]) setProfile(normaliseProfile(changes[PROFILE_KEY].newValue));
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      live = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);
  const update = useCallback(async (patch: Partial<Profile>) => {
    setProfile(await saveProfile(patch));
  }, []);
  return [profile, update];
}

// The signed-in session (null = signed out), through the one auth module.
export function useSession(): Session | null {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    let live = true;
    void getSession().then((s) => live && setSession(s));
    const off = onAuthChange(setSession);
    return () => {
      live = false;
      off();
    };
  }, []);
  return session;
}
