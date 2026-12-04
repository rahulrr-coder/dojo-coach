// Copied from extension/src/shared/auth.ts (friendlyAuthError). Supabase's messages, in the panel's words.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('already exists'))
    return 'That email already has an account.';
  if (m.includes('password') && (m.includes('at least') || m.includes('6 characters'))) return 'Password must be at least 6 characters.';
  if (m.includes('email') && m.includes('invalid')) return 'Enter a valid email address.';
  if (m.includes('fetch') || m.includes('network')) return 'Could not reach the server. Check your connection.';
  return 'Could not sign in. Try again.';
}

// Database errors (offline, RLS) in one readable line. Not copied: web only.
export function friendlyDataError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('fetch') || m.includes('network')) return 'Could not reach the server. Check your connection.';
  if (m.includes('jwt') || m.includes('permission') || m.includes('row-level security'))
    return 'Your session has expired or is not allowed to do that. Sign out and in again.';
  return 'Something went wrong talking to the server. Try again.';
}
