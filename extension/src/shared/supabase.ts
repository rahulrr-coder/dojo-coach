// The Supabase client, or null when the build has no keys (then auth.ts stays the local stub).
// Imported only by side-panel code through auth.ts: content scripts never load it (hard rule 3).
// Public anon key only; row-level security limits every user to their own rows.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Supabase keeps its session in chrome.storage.local (the panel has no reliable localStorage).
const chromeStorage = {
  getItem: async (key: string) => ((await chrome.storage.local.get(key))[key] as string | undefined) ?? null,
  setItem: async (key: string, value: string) => chrome.storage.local.set({ [key]: value }),
  removeItem: async (key: string) => chrome.storage.local.remove(key),
};

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { storage: chromeStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
      })
    : null;
