// Dojo Coach only acts on coding workouts. Other Dojo pages, the belt test in
// particular, must be left completely alone: no DOM reading, no editor polling.

export function isWorkoutPath(pathname: string): boolean {
  return pathname === '/dojo/workout' || pathname.startsWith('/dojo/workout/');
}

export function isWorkoutUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.origin === 'https://kalvium.community' && isWorkoutPath(u.pathname);
  } catch {
    return false;
  }
}
