// "Teach me in my own AI": builds a prompt the student pastes into ChatGPT, Gemini,
// Claude or any assistant, so it tutors them instead of handing over the solution.
// Pure text, no backend call and no API key. The student copies it themselves.

import type { DojoSnapshot } from './messages';
import { attemptTrail, type ChallengeMemory } from './memory';
import { LANGUAGE_LABELS } from './language';

export const MAX_PROMPT_CHARS = 4000;

const ROLE =
  "You are a Socratic DSA tutor using the UMPIRE method (Understand, Match a known pattern, Plan, Implement, Review, Evaluate). Teach me; don't solve it.";

const RULES = `Rules:
- Ask one question at a time and wait for my answer before you continue.
- Never write code or the final solution, in any language. No partial code and no pseudocode.
- Only after I have tried 3 times, explain the method in words (still no code).
- Respect the problem's constraints, including banned functions or operations and required complexity.
- Use only what is shown below. Do not claim to know hidden test cases.`;

const CLOSING = "Start by asking which UMPIRE step I'm stuck on.";

// Longest each variable part may be at full size; they all shrink together if needed.
const CAPS = { statement: 900, constraints: 450, examples: 350, code: 1000, failing: 450, hints: 600 };

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

export function buildTeachPrompt(snapshot: DojoSnapshot, memory: ChallengeMemory | null): string {
  const c = snapshot.challenge;
  const result = snapshot.testResult;
  const shown = result?.selectedCase && !result.selectedCase.hidden ? result.selectedCase : null;

  // Hints already seen: Dojo's opened hints, then what this coach said (short).
  const seen = [
    ...(snapshot.openedHints ?? []).map((h) => `Dojo hint: ${flat(h)}`),
    ...(memory?.hints ?? []).slice(-4).map((h) => `Coach (level ${h.level}${h.stage ? `, ${h.stage}` : ''}): ${flat(h.message)}`),
  ];

  const render = (scale: number): string => {
    const cap = (n: number) => Math.max(40, Math.floor(n * scale));
    const section = (name: string, body: string) => `${name}:\n${body}`;
    const parts: string[] = [];

    parts.push(
      section(
        'Problem',
        [
          c?.title ?? '(title not found)',
          clip(c?.statement ?? '', cap(CAPS.statement)),
          c?.inputFormat ? `Input: ${clip(c.inputFormat, cap(150))}` : '',
          c?.outputFormat ? `Output: ${clip(c.outputFormat, cap(150))}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    );
    if (c?.constraints) parts.push(section('Constraints and rules', clip(c.constraints, cap(CAPS.constraints))));
    if (c?.examples) parts.push(section('Examples', clip(c.examples, cap(CAPS.examples))));
    parts.push(`Language: ${LANGUAGE_LABELS[snapshot.language]}`);

    // The student's own code, and nothing else, goes inside the fence.
    const code = (snapshot.code ?? '').trim();
    parts.push(section('My current code', code ? `\`\`\`\n${clip(code, cap(CAPS.code))}\n\`\`\`` : '(nothing written yet)'));

    if (result) {
      const lines = [`Tests passed: ${result.passed}/${result.total}`];
      if (shown && shown.output.trim() !== shown.expectedOutput.trim()) {
        lines.push(
          `Failing case input: ${clip(shown.input, cap(120))}`,
          `Expected output: ${clip(shown.expectedOutput, cap(120))}`,
          `My output: ${clip(shown.output, cap(CAPS.failing - 240))}`,
        );
      }
      parts.push(section('Latest test run', lines.join('\n')));
    } else {
      parts.push('Latest test run: not run yet');
    }

    const trail = attemptTrail(memory);
    if (trail) parts.push(trail);
    if (seen.length > 0) parts.push(section('Hints I have already seen', clip(seen.map((s) => `- ${clip(s, 160)}`).join('\n'), cap(CAPS.hints))));

    return [ROLE, RULES, parts.join('\n\n'), CLOSING].join('\n\n');
  };

  // Shrink every variable part until the whole prompt fits.
  for (let scale = 1; scale > 0.1; scale *= 0.8) {
    const text = render(scale);
    if (text.length <= MAX_PROMPT_CHARS) return text;
  }
  return render(0.1).slice(0, MAX_PROMPT_CHARS - CLOSING.length - 2).trimEnd() + `\n\n${CLOSING}`;
}
