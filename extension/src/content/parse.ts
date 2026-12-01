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

// Splits a test-case panel's text on the label lines "Input", "Expected Output", "Output".
export function parseTestCase(regionText: string): TestCaseFields {
  const fields: Record<keyof TestCaseFields, string[]> = { input: [], expectedOutput: [], output: [] };
  let current: keyof TestCaseFields | null = null;
  for (const rawLine of regionText.split('\n')) {
    const label = rawLine.trim().replace(/:$/, '').toLowerCase();
    if (label === 'input') current = 'input';
    else if (label === 'expected output') current = 'expectedOutput';
    else if (label === 'output') current = 'output';
    else if (current) fields[current].push(rawLine);
  }
  const join = (lines: string[]) => lines.join('\n').trim();
  return {
    input: join(fields.input),
    expectedOutput: join(fields.expectedOutput),
    output: join(fields.output),
  };
}
