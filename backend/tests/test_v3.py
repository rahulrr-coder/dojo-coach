"""v3: thinking-ladder phases, skill level and site (contract in CLAUDE.md)."""

import json

import pytest
from fastapi.testclient import TestClient

from app import llm
from app.guard import find_level_leak, leak_check_applies
from app.main import app
from app.prompts import SITE_NOTES, SKILL_NOTES, SYSTEM_PROMPT, build_user_prompt
from app.schemas import CoachRequest

client = TestClient(app)

BASE = {
    "challenge": {
        "id": "two-sum",
        "title": "Two Sum",
        "statement": "Return the indices of the two numbers that add up to the target.",
        "constraints": "2 <= n <= 10^5",
        "examples": "[2,7,11,15], 9 -> [0,1]",
        "language": "python",
        "opened_hints": [],
    },
    "code": "",
    "test_run": {},
    "history_summary": "",
    "mode": "start",
    "level": 1,
    "student_reply": "",
}

GOOD = {
    "category": "approach",
    "evidence": "likely",
    "message": "Take the first example and say it out loud: what goes in and what must come out?",
    "question": "Which two numbers in that example add up to 9?",
    "level": 1,
    "stage": "understand",
    "phase": "understand",
    "phase_done": False,
}


def fake_llm(monkeypatch, replies):
    calls = []

    def complete(messages):
        calls.append(messages)
        return replies[min(len(calls), len(replies)) - 1]

    monkeypatch.setattr(llm, "complete", complete)
    return calls


def post(body, path="/coach"):
    return client.post(path, json=body)


# ---------- contract: defaults and validation ----------

def test_old_request_without_v3_fields_still_works(monkeypatch):
    fake_llm(monkeypatch, [json.dumps({k: v for k, v in GOOD.items() if k not in ("phase", "phase_done")})])
    r = post(BASE)
    assert r.status_code == 200
    body = r.json()
    assert body["phase"] == "understand"
    assert body["phase_done"] is False


def test_request_defaults():
    req = CoachRequest.model_validate(BASE)
    assert (req.site, req.phase, req.skill_level) == ("dojo", "understand", "intermediate")


@pytest.mark.parametrize("field,value", [("phase", "warmup"), ("skill_level", "expert"), ("site", "codeforces")])
def test_bad_v3_values_are_rejected(field, value):
    assert post(dict(BASE, **{field: value})).status_code == 422


@pytest.mark.parametrize("site", ["dojo", "leetcode", "hackerrank"])
@pytest.mark.parametrize("skill", ["beginner", "intermediate", "advanced"])
def test_every_site_and_skill_is_accepted(monkeypatch, site, skill):
    fake_llm(monkeypatch, [json.dumps(GOOD)])
    assert post(dict(BASE, site=site, skill_level=skill)).status_code == 200


# ---------- response: phase echo and phase_done ----------

@pytest.mark.parametrize("phase", ["understand", "brute_force", "optimise", "plan", "build"])
def test_response_phase_is_always_the_requested_one(monkeypatch, phase):
    # the model claims a different phase; the backend overwrites it
    other = "plan" if phase != "plan" else "build"
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, phase=other))])
    r = post(dict(BASE, phase=phase, level=2))
    assert r.status_code == 200
    assert r.json()["phase"] == phase


def test_phase_done_passes_through_in_start_mode(monkeypatch):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, phase_done=True))])
    assert post(dict(BASE, phase="understand", student_reply="Find two numbers that sum to the target")).json()["phase_done"] is True


def test_phase_done_is_forced_false_in_debug_mode(monkeypatch):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, category="logic", evidence="observed", phase_done=True))])
    r = post(dict(BASE, phase="brute_force"), path="/diagnose")
    assert r.status_code == 200
    assert r.json()["phase_done"] is False
    assert r.json()["phase"] == "brute_force"  # echoed unchanged


def test_phase_done_is_always_false_in_build(monkeypatch):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, stage="implement", phase_done=True))])
    assert post(dict(BASE, phase="build")).json()["phase_done"] is False


@pytest.mark.parametrize("junk", ["true", "yes", 1, None])
def test_phase_done_must_be_a_real_boolean(monkeypatch, junk):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, phase_done=junk))])
    assert post(BASE).json()["phase_done"] is False


def test_fallback_keeps_the_requested_phase(monkeypatch):
    fake_llm(monkeypatch, ["not json"])
    body = post(dict(BASE, phase="optimise", level=2)).json()
    assert body["category"] == "unknown"
    assert body["phase"] == "optimise"
    assert body["phase_done"] is False
    assert body["level"] == 2


# ---------- guard ----------

def test_leak_check_applies_by_phase_and_level():
    assert leak_check_applies(3, "brute_force")
    assert leak_check_applies(2, "understand")
    assert leak_check_applies(1, "optimise") and not leak_check_applies(2, "optimise")
    assert not leak_check_applies(1, "plan") and not leak_check_applies(3, "plan")
    assert not leak_check_applies(1, "build")
    # debug mode / v2 callers (no phase): level 1 only, as before
    assert leak_check_applies(1, None) and not leak_check_applies(2, None)


def test_leak_guard_fires_in_brute_force_at_level_3():
    assert find_level_leak(3, "Use a hash map to remember numbers.", phase="brute_force") == "hash map"


def test_leak_guard_does_not_fire_in_plan():
    assert find_level_leak(1, "Plan: use a hash map and walk the list once.", phase="plan") is None


def test_leak_guard_in_optimise_only_at_level_1():
    assert find_level_leak(1, "Think about a hash map.", phase="optimise") == "hash map"
    assert find_level_leak(2, "A hash map removes the repeated search.", phase="optimise") is None


def test_brute_force_leak_is_retried_with_the_phase_in_the_note(monkeypatch):
    leaked = dict(GOOD, level=3, message="Try a hash map instead.", phase="brute_force")
    clean = dict(GOOD, level=3, message="Try every pair of positions and check each sum.", phase="brute_force")
    calls = fake_llm(monkeypatch, [json.dumps(leaked), json.dumps(clean)])
    r = post(dict(BASE, phase="brute_force", level=3))
    assert r.status_code == 200
    assert r.json()["message"] == clean["message"]
    assert len(calls) == 2
    retry_note = calls[1][-1]["content"]
    assert "'brute_force' phase" in retry_note and "hash map" in retry_note


def test_plan_phase_may_name_the_technique(monkeypatch):
    plan = dict(GOOD, stage="plan", phase="plan", message="Your steps could walk the list once and remember what you saw in a hash map.")
    calls = fake_llm(monkeypatch, [json.dumps(plan)])
    r = post(dict(BASE, phase="plan"))
    assert r.json()["message"] == plan["message"]
    assert len(calls) == 1


def test_debug_mode_keeps_the_level_1_only_rule(monkeypatch):
    # A debug reply at level 2 may name a technique, whatever the phase field says.
    reply = dict(GOOD, category="efficiency", evidence="likely", stage="evaluate", level=2, message="A hash map would avoid the repeated scan.")
    calls = fake_llm(monkeypatch, [json.dumps(reply)])
    r = post(dict(BASE, phase="brute_force", level=2), path="/diagnose")
    assert r.json()["message"] == reply["message"]
    assert len(calls) == 1


def test_code_is_still_blocked_in_every_phase(monkeypatch):
    leaked = dict(GOOD, message="Try this:\n```python\nfor i in range(n):\n```")
    calls = fake_llm(monkeypatch, [json.dumps(leaked)])
    r = post(dict(BASE, phase="build", skill_level="beginner"))
    assert r.json()["category"] == "unknown"
    assert len(calls) == 3
    assert "```" not in r.json()["message"]


# ---------- prompt ----------

def test_system_prompt_has_the_phase_block():
    for phase in ("understand", "brute_force", "optimise", "plan", "build"):
        assert f"- {phase}:" in SYSTEM_PROMPT
    assert "Never mention or hint at anything faster" in SYSTEM_PROMPT
    assert "A correct slow answer is a real answer" in SYSTEM_PROMPT
    assert "If the brute force already fits the constraints" in SYSTEM_PROMPT
    assert "a bigger level never moves to the next phase" in SYSTEM_PROMPT


def test_system_prompt_has_the_phase_done_rules():
    assert "phase_done: set it to true ONLY when" in SYSTEM_PROMPT
    assert "A wrong or half-right reply is false" in SYSTEM_PROMPT
    assert "Asking for the answer is false" in SYSTEM_PROMPT
    assert '"phase_done": true or false' in SYSTEM_PROMPT


def test_system_prompt_keeps_the_older_teaching_rules():
    assert "Never hand over the complete recipe" in SYSTEM_PROMPT
    assert "Misconceptions come before depth" in SYSTEM_PROMPT
    assert "Never write code in ANY language" in SYSTEM_PROMPT


def _prompt(**over):
    return build_user_prompt(CoachRequest.model_validate(dict(BASE, **over)))


def test_user_prompt_names_the_phase_in_start_mode_only():
    assert "Phase: brute_force." in _prompt(phase="brute_force")
    assert "Phase:" not in _prompt(mode="debug", phase="brute_force")


@pytest.mark.parametrize("skill", ["beginner", "intermediate", "advanced"])
def test_user_prompt_carries_the_skill_note(skill):
    assert SKILL_NOTES[skill] in _prompt(skill_level=skill)


def test_skill_notes_never_loosen_the_no_code_rule():
    assert "never gets code" in SKILL_NOTES["beginner"]
    assert "never gets code" in SKILL_NOTES["advanced"]
    assert "define" in SKILL_NOTES["beginner"].lower()
    assert "2 short sentences" in SKILL_NOTES["advanced"]


@pytest.mark.parametrize("site,line", [("dojo", "Site: Dojo."), ("leetcode", "Site: LeetCode."), ("hackerrank", "Site: HackerRank.")])
def test_user_prompt_has_the_site_line(site, line):
    assert line in _prompt(site=site)
    assert SITE_NOTES[site] in _prompt(site=site)


def test_site_notes_say_what_the_student_writes():
    assert "no input reading" in SITE_NOTES["leetcode"]
    assert "can NOT see" in SITE_NOTES["hackerrank"]
    assert "never ask them to change that line" in SITE_NOTES["hackerrank"]


def test_default_prompt_is_dojo_intermediate_understand():
    p = _prompt()
    assert "Site: Dojo." in p and "Phase: understand." in p and "skill level: intermediate" in p
