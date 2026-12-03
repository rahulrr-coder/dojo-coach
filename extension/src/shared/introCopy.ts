// Copy for the panel's intro state, kept pure so it can be tested.
import type { DojoSnapshot } from './messages';

// Line number in a compiler/runtime message: "Main.java:7: error", "line 7".
export function errorLine(text: string | undefined | null): number | null {
  const m = /:(\d+):|line (\d+)/i.exec(text ?? '');
  const n = m ? Number(m[1] ?? m[2]) : NaN;
  return Number.isFinite(n) ? n : null;
}

export interface IntroCopy {
  label: string; // mono label above the heading; '' when there is nothing to say yet
  title: string;
  sub: string;
}

export const INTRO_SUB = "You write every line. I'll point you at the spot and you make the fix.";

// `freshFailure` = a failing run whose code hasn't been edited since.
export function introCopy(snapshot: DojoSnapshot, freshFailure: boolean): IntroCopy {
  const r = snapshot.testResult;
  const label = r ? `TESTS · ${r.passed}/${r.total}` : '';
  if (!freshFailure || !r) return { label, title: "Stuck? Let's find your next step.", sub: INTRO_SUB };
  if (r.checksFailed) {
    return { label: `${label} · CHECK FAILED`, title: 'Tests pass, but a required check failed.', sub: INTRO_SUB };
  }
  const compiler = r.selectedCase?.compilerMessage;
  if (compiler) {
    const line = errorLine(compiler);
    return {
      label: line ? `COMPILE ERROR · LINE ${line}` : label,
      title: "So close. It didn't compile yet.",
      sub: INTRO_SUB,
    };
  }
  return { label, title: 'Not quite yet.', sub: INTRO_SUB };
}
