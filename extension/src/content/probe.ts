// The probe: a demo-build-only helper for the morning check on the live sites. From the page console:
//   window.postMessage({ source: 'dojo-coach-probe' }, '*')
// it prints one table of what the adapter found (counts and yes/no, never the code or the statement text),
// so you can see which selector in the site's adapter table to fix. It only logs to the console: nothing is
// stored or sent anywhere. On a page that is not a practice page it reads nothing (hard rule 7).

import { LANGUAGE_LABELS, normalizeLanguage } from '../shared/language';
import type { DojoSnapshot } from '../shared/messages';
import type { Regions, RunState } from './sites/types';

export const PROBE_SOURCE = 'dojo-coach-probe';

// Compiled out of a normal build; on with `VITE_DEMO_MODE=true npm run build`.
export const PROBE_ENABLED = import.meta.env.VITE_DEMO_MODE === 'true';

export interface ProbeInput {
  site: string;
  practice: boolean;
  snapshot: DojoSnapshot | null; // null when not a practice page: nothing was read
  monacoLanguage: string | null;
  pageLanguage: string | null; // the adapter's raw language text
  run: RunState | null;
  regions: Regions | null;
}

const yes = (value: boolean) => (value ? 'yes' : 'NO');

export function buildProbeReport(input: ProbeInput): Record<string, string | number> {
  const report: Record<string, string | number> = { site: input.site, 'practice page?': yes(input.practice) };
  const s = input.snapshot;
  if (!input.practice || !s) return report; // off a practice page: say so and read nothing
  const c = s.challenge;
  const statementChars = c ? [c.statement, c.inputFormat, c.outputFormat].join('').length : 0;
  const lines = s.code ? s.code.split('\n').length : 0;
  const language = normalizeLanguage(input.monacoLanguage) ?? normalizeLanguage(input.pageLanguage);
  const t = s.testResult;
  Object.assign(report, {
    'challenge id': c?.id ?? '(none)',
    title: c?.title ?? '(none)',
    'statement chars': statementChars,
    'examples found?': yes(!!c?.examples.trim()),
    'constraints found?': yes(!!c?.constraints.trim()),
    'hints opened': s.openedHints.length,
    'code lines': lines,
    'language (Monaco id)': input.monacoLanguage ?? '(none)',
    'language (page text)': input.pageLanguage ?? '(none)',
    'language (normalised)': language ? LANGUAGE_LABELS[language] : 'unsupported',
    'test result': t ? `${t.passed}/${t.total} · ${t.text}` : '(none)',
    'visible case?': yes(!!t?.selectedCase),
    'run state': input.run ? `${input.run.running ? 'running' : 'idle'} · score "${input.run.score}"` : '(adapter cannot tell)',
    'region: problem': yes(!!input.regions?.problem),
    'region: code': yes(!!input.regions?.code),
    'region: tests': yes(!!input.regions?.tests),
  });
  return report;
}
