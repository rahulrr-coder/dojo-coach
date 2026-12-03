"""Coaching flow: build the prompt, call the model, validate, run the no-code guard."""

import json
import logging

from pydantic import ValidationError

from . import llm
from .guard import find_code, find_level_leak
from .prompts import LEVEL1_NOTE, PHASE_LEAK_NOTE, RETRY_NOTE, SYSTEM_PROMPT, build_user_prompt
from .schemas import CoachRequest, CoachResponse

log = logging.getLogger("dojo_coach")

MAX_ATTEMPTS = 3


def _fallback(req: CoachRequest) -> CoachResponse:
    """Safe reply when the model keeps failing the guard or returns bad JSON."""
    return CoachResponse(
        category="unknown",
        evidence="likely",
        message="Let's slow down and think it through together.",
        question="In your own words, what is the first thing your code needs to figure out for this input?",
        level=req.level,
        stage="understand",
        phase=req.phase,
        phase_done=False,
    )


def _parse(raw: str, req: CoachRequest) -> CoachResponse:
    data = json.loads(raw)
    data["level"] = req.level  # the panel decides the level, not the model
    data["phase"] = req.phase  # ...and the phase: the extension moves the student forward, not the model
    # phase_done only means something in start mode, and never in the build phase.
    data["phase_done"] = data.get("phase_done") is True and req.mode == "start" and req.phase != "build"
    return CoachResponse.model_validate(data)


def coach(req: CoachRequest) -> CoachResponse:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": build_user_prompt(req)},
    ]
    for attempt in range(1, MAX_ATTEMPTS + 1):
        raw = llm.complete(messages)
        try:
            reply = _parse(raw, req)
        except (json.JSONDecodeError, ValidationError) as err:
            log.warning("bad model output (attempt %d): %s", attempt, str(err)[:200])
            messages += [
                {"role": "assistant", "content": raw},
                {"role": "user", "content": "Reply with valid JSON using exactly the required keys and values."},
            ]
            continue

        reason = find_code(reply.message) or find_code(reply.question)
        # Debug mode has no ladder phase: its level-1 rule is unchanged.
        phase = req.phase if req.mode == "start" else None
        leak = None if reason else find_level_leak(req.level, reply.message, reply.question, phase=phase)
        if reason is None and leak is None:
            return reply
        log.warning("guard blocked reply (attempt %d): %s", attempt, reason or f"named '{leak}' in {phase or 'debug'} L{req.level}")
        if reason:
            note = RETRY_NOTE
        elif phase:
            note = PHASE_LEAK_NOTE.format(word=leak, phase=phase)
        else:
            note = LEVEL1_NOTE.format(word=leak)
        messages += [
            {"role": "assistant", "content": raw},
            {"role": "user", "content": note},
        ]

    return _fallback(req)
