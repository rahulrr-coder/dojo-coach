// Builds the API-contract request from a page snapshot and calls the backend.
// The extension holds no API keys: every model call goes through the backend.

import { BACKEND_URL } from '../shared/config';
import type { DojoSnapshot } from '../shared/messages';
import { looksLikeError, type Language } from '../shared/language';
import { isStage, type Stage } from '../shared/umpire';
import { isPhase, type Phase } from '../shared/ladder';
import type { Site } from '../shared/site';

export type Mode = 'start' | 'debug';
export type Endpoint = '/coach' | '/diagnose';
export type SkillLevel = 'beginner' | 'intermediate' | 'advanced';

export type Category =
  | 'approach'
  | 'syntax'
  | 'runtime'
  | 'logic'
  | 'edge_case'
  | 'efficiency'
  | 'constraint_violation'
  | 'unknown';

// Mirrors the API contract in CLAUDE.md.
export interface CoachRequest {
  challenge: {
    id: string;
    title: string;
    statement: string;
    constraints: string;
    examples: string;
    language: Language;
    opened_hints: string[];
  };
  code: string;
  test_run: {
    passed: number;
    total: number;
    visible_input: string;
    expected_output: string;
    actual_output: string;
    error_text: string;
  };
  history_summary: string;
  mode: Mode;
  level: number;
  student_reply: string;
  // v3 (optional in the contract; an older backend ignores them)
  site: Site;
  phase: Phase;
  skill_level: SkillLevel;
}

export interface CoachResponse {
  category: Category;
  evidence: 'observed' | 'likely';
  message: string;
  question: string;
  level: number;
  stage?: Stage; // the UMPIRE step this hint teaches
  phase?: Phase; // v3: the phase this hint is about (always the requested one)
  phase_done?: boolean; // v3: the student's reply showed this phase; the extension then opens the next
}

// Backend field limits (backend/app/schemas.py); longer values would get a 422.
const MAX_TEXT = 8000;
const MAX_CODE = 12000;
const MAX_REPLY = 2000;
const cap = (text: string, max: number) => (text.length > max ? text.slice(0, max) : text);

export const MAX_LEVEL = 3;

export function buildRequest(
  snapshot: DojoSnapshot,
  mode: Mode,
  level: number,
  studentReply = '',
  historySummary = '',
  // v3: the thinking-ladder phase (sent in debug mode too; the backend echoes it) and the skill level.
  extra: { phase?: Phase; skillLevel?: SkillLevel } = {},
): CoachRequest {
  const c = snapshot.challenge;
  const statement = [
    c?.statement ?? '',
    c?.inputFormat ? `Input Format:\n${c.inputFormat}` : '',
    c?.outputFormat ? `Output Format:\n${c.outputFormat}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const result = snapshot.testResult;
  const shown = result?.selectedCase && !result.selectedCase.hidden ? result.selectedCase : null;
  const output = shown?.output ?? '';
  // Dojo shows a compile error in its own "Compiler Message" box; a traceback,
  // Java exception or JS error printed as the output also goes in error_text.
  const compilerMessage = shown?.compilerMessage ?? '';
  const isError = looksLikeError(output);
  // A failed required check (e.g. a banned function) is the real problem when the tests all pass.
  const checks = result?.checksFailed ? `Dojo: ${result.checksFailed} (all visible tests may pass; a required check such as a banned function or operation failed)` : '';
  const errorText = compilerMessage || (isError ? output : '') || checks;

  return {
    challenge: {
      id: c?.id ?? '',
      title: c?.title ?? '',
      statement: cap(statement, MAX_TEXT),
      constraints: cap(c?.constraints ?? '', MAX_TEXT),
      examples: cap(c?.examples ?? '', MAX_TEXT),
      language: snapshot.language ?? 'python',
      opened_hints: (snapshot.openedHints ?? []).slice(0, 3),
    },
    code: cap(snapshot.code ?? '', MAX_CODE),
    test_run: {
      passed: result?.passed ?? 0,
      total: result?.total ?? 0,
      visible_input: cap(shown?.input ?? '', MAX_TEXT),
      expected_output: cap(shown?.expectedOutput ?? '', MAX_TEXT),
      actual_output: isError ? '' : cap(output, MAX_TEXT),
      error_text: cap(errorText, MAX_TEXT),
    },
    history_summary: cap(historySummary, 4000),
    mode,
    level: Math.min(Math.max(Math.round(level), 1), MAX_LEVEL),
    student_reply: cap(studentReply.trim(), MAX_REPLY),
    site: snapshot.site ?? 'dojo',
    phase: extra.phase ?? 'understand',
    skill_level: extra.skillLevel ?? 'intermediate',
  };
}

export class CoachError extends Error {}

const TIMEOUT_MS = 60_000;

export async function callCoach(endpoint: Endpoint, body: CoachRequest): Promise<CoachResponse> {
  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new CoachError(`The coach took longer than ${TIMEOUT_MS / 1000} s to answer. Try again.`);
    }
    throw new CoachError(
      `Backend not running at ${BACKEND_URL}. Start it with: cd backend && uvicorn app.main:app --reload --port 8000`,
    );
  }

  if (!res.ok) {
    const detail = await readDetail(res);
    if (res.status === 503) throw new CoachError(`Coach not configured (503): ${detail}`);
    if (res.status === 502) throw new CoachError(`Coach could not get an answer (502): ${detail}`);
    if (res.status === 422) throw new CoachError(`Backend rejected the request (422): ${detail}`);
    throw new CoachError(`Backend error ${res.status}: ${detail}`);
  }

  const data = (await res.json().catch(() => null)) as Partial<CoachResponse> | null;
  if (!data || typeof data.message !== 'string' || typeof data.question !== 'string') {
    throw new CoachError('The backend sent a reply in an unexpected format.');
  }
  return {
    ...(data as CoachResponse),
    stage: isStage(data.stage) ? data.stage : undefined,
    phase: isPhase(data.phase) ? data.phase : undefined,
    phase_done: data.phase_done === true,
  };
}

// FastAPI errors look like {"detail": "text"} or, for 422, {"detail": [{"msg": ..., "loc": [...]}]}.
async function readDetail(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = body?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string; loc?: unknown[] };
    return `${first.msg ?? 'invalid field'}${first.loc ? ` at ${first.loc.join('.')}` : ''}`;
  }
  return res.statusText || 'no details';
}
