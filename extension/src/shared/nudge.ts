// The one-time "sign in to keep your progress" line on the win screen (signed-out students only).
// Shown on one win, then never again on this computer. Local only.

export const NUDGE_KEY = 'dc:signinNudge';

export async function nudgeSeen(): Promise<boolean> {
  return !!(await chrome.storage.local.get(NUDGE_KEY))[NUDGE_KEY];
}

export async function markNudgeSeen(): Promise<void> {
  await chrome.storage.local.set({ [NUDGE_KEY]: true });
}
