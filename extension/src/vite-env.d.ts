/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string; // the public anon key only, never service_role
  readonly VITE_DEMO_MODE?: string;
  readonly VITE_BACKEND_URL?: string;
  readonly VITE_WEB_URL?: string; // the web app, linked from the profile
}
