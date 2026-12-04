// Mirror of solve_points() in supabase/migrations/20261204_squads.sql. The database is the source
// of truth for the boards; this is for explaining the rule in the UI.
export function solvePoints(unaided: boolean, maxLevel: number): number {
  if (unaided || maxLevel === 0) return 3;
  if (maxLevel === 1) return 2;
  if (maxLevel === 2) return 1;
  return 0.5;
}
