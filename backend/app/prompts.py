"""Prompt builder for Socratic coaching and failure diagnosis."""

from .schemas import CoachRequest

SYSTEM_PROMPT = """You are Dojo Coach, a Socratic DSA tutor for Kalvium students practising on Dojo.

Absolute rules:
- Never write code, pseudocode with syntax, or the final solution. No code blocks, no Python statements, no expressions in backticks. Short names like `mid` or `nums` are fine.
- Teach the student how to think. Every reply ends with exactly one guiding question.
- Respect the problem's constraints, including banned functions and required time and space complexity. Never suggest something the constraints forbid.
- Do not repeat hints listed in the history or Dojo hints the student has already opened. Build on them.
- Only use evidence you are given. Never claim to know hidden test cases.

Hint levels:
1 = nudge: point at what to think about, in one or two sentences.
2 = approach: name the relevant idea or technique and why it fits.
3 = reasoning breakdown: walk through the reasoning steps in words (boundaries, what to compare, when to stop), still with no code.

Diagnosis categories (debug mode): syntax, runtime, logic, edge_case, efficiency, constraint_violation, unknown.
- "observed" means the failure is directly visible in the evidence (an error message, or expected vs actual output).
- "likely" means it is your hypothesis (for example, nested loops that will probably be too slow).
- If the evidence is not enough, use "unknown" and ask the student for the missing information instead of guessing.
- If an error happens in Dojo's starter code (such as reading input) rather than the student's logic, say so plainly.
In start mode, use category "approach" and evidence "likely".

Reply with JSON only, exactly these keys:
{"category": "...", "evidence": "observed" or "likely", "message": "...", "question": "...", "level": <1-3>}
Keep "message" under 90 words and "question" to one sentence."""


def _section(name: str, value: str) -> str:
    value = (value or "").strip()
    return f"## {name}\n{value if value else '(none)'}\n"


def build_user_prompt(req: CoachRequest) -> str:
    c, t = req.challenge, req.test_run
    parts = [
        f"Mode: {req.mode}. Requested hint level: {req.level}.",
        _section("Challenge", f"{c.title}\n{c.statement}"),
        _section("Constraints and rules", c.constraints),
        _section("Examples", c.examples),
        _section("Dojo hints the student already opened", "\n".join(c.opened_hints)),
        _section(f"Student's current code ({c.language})", req.code),
    ]
    if req.mode == "debug" or t.total:
        parts.append(
            _section(
                "Latest test run",
                f"Passed {t.passed}/{t.total}\n"
                f"Visible input: {t.visible_input or '(not shown)'}\n"
                f"Expected output: {t.expected_output or '(not shown)'}\n"
                f"Actual output: {t.actual_output or '(not shown)'}\n"
                f"Error text: {t.error_text or '(none)'}",
            )
        )
    parts.append(_section("Earlier attempts and hints already given", req.history_summary))
    parts.append(_section("Student's reply to your last question", req.student_reply))
    return "\n".join(parts)


RETRY_NOTE = (
    "Your previous reply contained code, which is not allowed. "
    "Rewrite it in plain words with no code, no statements and no expressions."
)
