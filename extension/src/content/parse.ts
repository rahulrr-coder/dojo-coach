// Pure text helpers for reading a Dojo challenge. No DOM access here, so these
// can be tested with plain strings.

export interface ChallengeSections {
  description: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string; // "Constraints" and "Note" sections (rules like banned functions)
  examples: string;
}

export interface TestCaseFields {
  input: string;
  expectedOutput: string;
  output: string;
  compilerMessage: string; // Dojo's "Compiler Message" box (Java/C++ compile errors)
}

const HEADING_RE = /^(Input Format|Output Format|Constraints|Examples?(?:\s*\d+)?|Note)\s*:?\s*(.*)$/i;

// Text after the "Challenge #N" label, minus the "Skip in 4m 24s" button. The
// countdown changes every second, so it must stay out of the statement and hash.
export function extractStatement(paneText: string, labelText: string): string {
  const at = paneText.indexOf(labelText);
  let rest = at >= 0 ? paneText.slice(at + labelText.length) : paneText;
  rest = rest.replace(/^\s*Skip\b[^\n]*/i, '');
  return rest.trim();
}

export function splitSections(statement: string): ChallengeSections {
  const buckets: Record<keyof ChallengeSections, string[]> = {
    description: [],
    inputFormat: [],
    outputFormat: [],
    constraints: [],
    examples: [],
  };
  let current: keyof ChallengeSections = 'description';

  for (const rawLine of statement.split('\n')) {
    const line = rawLine.trim();
    const heading = line.match(HEADING_RE);
    if (heading) {
      const name = heading[1].toLowerCase();
      if (name === 'input format') current = 'inputFormat';
      else if (name === 'output format') current = 'outputFormat';
      else if (name.startsWith('example')) current = 'examples';
      else current = 'constraints'; // Constraints, Note
      if (heading[2]) buckets[current].push(heading[2]); // "Note: Do not use…" on one line
      continue;
    }
    buckets[current].push(line);
  }

  const join = (lines: string[]) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    description: join(buckets.description),
    inputFormat: join(buckets.inputFormat),
    outputFormat: join(buckets.outputFormat),
    constraints: join(buckets.constraints),
    examples: join(buckets.examples),
  };
}

export function firstSentence(text: string, maxChars = 120): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const match = flat.match(/^.*?[.!?](?=\s|$)/);
  const sentence = match ? match[0] : flat;
  return sentence.length > maxChars ? `${sentence.slice(0, maxChars - 1).trimEnd()}…` : sentence;
}

// 32-bit FNV-1a over the whitespace-collapsed text, as 8 hex characters.
export function hashText(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// Splits a test-case panel's text on the label lines "Input", "Expected Output",
// "Compiler Message" (shown between them on a compile error) and "Output".
export function parseTestCase(regionText: string): TestCaseFields {
  const fields: Record<keyof TestCaseFields, string[]> = { input: [], expectedOutput: [], output: [], compilerMessage: [] };
  let current: keyof TestCaseFields | null = null;
  for (const rawLine of regionText.split('\n')) {
    const label = rawLine.trim().replace(/:$/, '').toLowerCase();
    if (label === 'input') current = 'input';
    else if (label === 'expected output') current = 'expectedOutput';
    else if (label === 'output') current = 'output';
    else if (label === 'compiler message') current = 'compilerMessage';
    else if (current) fields[current].push(rawLine);
  }
  const join = (lines: string[]) => lines.join('\n').trim();
  return {
    input: join(fields.input),
    expectedOutput: join(fields.expectedOutput),
    output: join(fields.output),
    compilerMessage: join(fields.compilerMessage),
  };
}

// ---- Opened hints -------------------------------------------------------------
// Dojo's Hints panel lists "Hint 1" to "Hint 3". A hint that isn't opened yet shows
// "This hint is hidden. Would you like to view it?" behind a "View Hint" button.
// This only parses text already on the page; it never clicks anything.

const HINT_HEADING_RE = /^Hint\s*([1-3])\b\s*[:.\-]?\s*(.*)$/i;
const HINT_HIDDEN_RE = /this hint is hidden|would you like to view it/i;
const HINT_BUTTON_RE = /^(view|show|hide|unlock)\s+hint$/i;
const MAX_HINT_CHARS = 1000;

// Returns the revealed hints as { n: 1-3, text }. Hidden or locked ones are skipped.
export function parseOpenedHints(regionText: string): Array<{ n: number; text: string }> {
  const found: Array<{ n: number; lines: string[] }> = [];
  let current: { n: number; lines: string[] } | null = null;
  for (const rawLine of regionText.split('\n')) {
    const line = rawLine.trim();
    const heading = line.match(HINT_HEADING_RE);
    // A heading is a short line starting with "Hint N"; ignore sentences that merely begin that way.
    if (heading && line.length <= 12 + heading[2].length && (heading[2] === '' || heading[2].length < 200)) {
      current = { n: Number(heading[1]), lines: heading[2] ? [heading[2]] : [] };
      found.push(current);
      continue;
    }
    if (current && line && !HINT_BUTTON_RE.test(line)) current.lines.push(line);
  }

  const byNumber = new Map<number, string>();
  for (const { n, lines } of found) {
    const text = lines.join('\n').trim();
    if (!text || HINT_HIDDEN_RE.test(text)) continue;
    if (text.length < 80 && /\blocked\b/i.test(text)) continue;
    if (!byNumber.has(n)) byNumber.set(n, text.slice(0, MAX_HINT_CHARS));
  }
  return [...byNumber].map(([n, text]) => ({ n, text })).sort((a, b) => a.n - b.n);
}

// True when the text is the Hints view rather than the problem description.
export function looksLikeHintsView(paneText: string): boolean {
  return /^\s*Hint\s*1\b/im.test(paneText) && !/Input Format/i.test(paneText);
}
