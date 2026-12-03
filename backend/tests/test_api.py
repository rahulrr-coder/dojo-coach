import json

import pytest
from fastapi.testclient import TestClient

from app import llm
from app.main import app

client = TestClient(app)

REQUEST = {
    "challenge": {
        "id": "abc123",
        "title": "Challenge #1: Given a non-negative integer x, return the square root of x rounded down.",
        "statement": "Return the square root of x rounded down.",
        "constraints": "Do not use any built-in exponent, power, or square-root function.",
        "examples": "8 -> 2",
        "language": "python",
        "opened_hints": [],
    },
    "code": "def my_sqrt(x):\n    return 0",
    "test_run": {"passed": 2, "total": 15, "visible_input": "8", "expected_output": "2", "actual_output": "0", "error_text": ""},
    "history_summary": "",
    "mode": "start",
    "level": 1,
    "student_reply": "",
}

GOOD = {
    "category": "approach",
    "evidence": "likely",
    "message": "Squares grow as numbers grow, so you can rule out large ranges at once.",
    "question": "How could you use that to avoid checking every number?",
    "level": 1,
    "stage": "match",
}


def fake_llm(monkeypatch, replies):
    calls = []

    def complete(messages):
        calls.append(messages)
        return replies[min(len(calls), len(replies)) - 1]

    monkeypatch.setattr(llm, "complete", complete)
    return calls


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_coach_returns_contract_shape(monkeypatch):
    fake_llm(monkeypatch, [json.dumps(GOOD)])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert set(r.json()) == {"category", "evidence", "message", "question", "level", "stage", "phase", "phase_done"}
    assert r.json()["level"] == 1
    assert r.json()["stage"] == "match"


def test_guard_retries_then_accepts(monkeypatch):
    leaked = dict(GOOD, message="Try this:\n```python\nlo, hi = 0, x\n```")
    calls = fake_llm(monkeypatch, [json.dumps(leaked), json.dumps(GOOD)])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert r.json()["message"] == GOOD["message"]
    assert len(calls) == 2


def test_guard_falls_back_when_model_keeps_leaking(monkeypatch):
    leaked = dict(GOOD, question="mid = (lo + hi) // 2")
    fake_llm(monkeypatch, [json.dumps(leaked)])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    body = r.json()
    assert body["category"] == "unknown"
    assert "```" not in body["message"]


def test_bad_json_falls_back(monkeypatch):
    fake_llm(monkeypatch, ["not json"])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert r.json()["category"] == "unknown"


def test_diagnose_forces_debug_mode(monkeypatch):
    calls = fake_llm(monkeypatch, [json.dumps(dict(GOOD, category="logic", evidence="observed"))])
    r = client.post("/diagnose", json=REQUEST)
    assert r.status_code == 200
    assert "Mode: debug" in calls[0][1]["content"]
    assert r.json()["evidence"] == "observed"


def test_level_out_of_range_is_rejected():
    r = client.post("/coach", json=dict(REQUEST, level=4))
    assert r.status_code == 422


def test_missing_key_returns_503(monkeypatch):
    def complete(messages):
        raise llm.LLMNotConfigured("OPENAI_API_KEY is not set in backend/.env")

    monkeypatch.setattr(llm, "complete", complete)
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 503


def test_rejected_key_gives_clear_message(monkeypatch):
    import httpx
    import openai

    def complete(messages):
        resp = httpx.Response(401, request=httpx.Request("POST", "https://api.openai.com/v1/chat/completions"))
        raise openai.AuthenticationError("Incorrect API key provided", response=resp, body=None)

    monkeypatch.setattr(llm, "complete", complete)
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 502
    assert "rejected the API key" in r.json()["detail"]


def test_level1_leak_is_retried(monkeypatch):
    leaked = dict(GOOD, message="Consider a binary search over the answers.")
    calls = fake_llm(monkeypatch, [json.dumps(leaked), json.dumps(GOOD)])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert r.json()["message"] == GOOD["message"]
    assert len(calls) == 2


@pytest.mark.parametrize("raw,expected", [("C++", "cpp"), ("java", "java"), ("NodeJS", "javascript"), ("", "python")])
def test_language_is_normalised_and_sent_to_model(monkeypatch, raw, expected):
    from app.schemas import LANGUAGE_NAMES

    calls = fake_llm(monkeypatch, [json.dumps(GOOD)])
    body = json.loads(json.dumps(REQUEST))
    body["challenge"]["language"] = raw
    r = client.post("/coach", json=body)
    assert r.status_code == 200
    assert f"Language: {LANGUAGE_NAMES[expected]}" in calls[0][1]["content"]


def test_unknown_language_is_rejected():
    body = json.loads(json.dumps(REQUEST))
    body["challenge"]["language"] = "ruby"
    assert client.post("/coach", json=body).status_code == 422


@pytest.mark.parametrize("stage", ["understand", "match", "plan", "implement", "review", "evaluate"])
def test_every_umpire_stage_is_accepted(monkeypatch, stage):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, stage=stage))])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert r.json()["stage"] == stage


def test_invalid_stage_is_retried(monkeypatch):
    calls = fake_llm(monkeypatch, [json.dumps(dict(GOOD, stage="brainstorm")), json.dumps(GOOD)])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    assert r.json()["stage"] == "match"
    assert len(calls) == 2


def test_missing_stage_is_retried(monkeypatch):
    no_stage = {k: v for k, v in GOOD.items() if k != "stage"}
    calls = fake_llm(monkeypatch, [json.dumps(no_stage), json.dumps(GOOD)])
    assert client.post("/coach", json=REQUEST).json()["stage"] == "match"
    assert len(calls) == 2


def test_invalid_stage_every_time_falls_back_to_understand(monkeypatch):
    fake_llm(monkeypatch, [json.dumps(dict(GOOD, stage="brainstorm"))])
    r = client.post("/coach", json=REQUEST)
    assert r.status_code == 200
    body = r.json()
    assert body["category"] == "unknown"
    assert body["stage"] == "understand"


def test_prompt_teaches_the_umpire_stages():
    from app.prompts import SYSTEM_PROMPT

    for word in ("understand", "match", "plan", "implement", "review", "evaluate", "UMPIRE", '"stage"'):
        assert word in SYSTEM_PROMPT


def test_prompt_keeps_the_framework_internal():
    from app.prompts import SYSTEM_PROMPT

    assert "Framework (internal)" in SYSTEM_PROMPT
    assert 'never write "UMPIRE"' in SYSTEM_PROMPT


def test_prompt_level_3_leaves_the_last_step_to_the_student():
    from app.prompts import SYSTEM_PROMPT

    assert "Never hand over the complete recipe" in SYSTEM_PROMPT
    assert "leave at least one key decision for them" in SYSTEM_PROMPT


def test_prompt_helps_translate_logic_into_the_language_without_code():
    from app.prompts import SYSTEM_PROMPT

    assert "Knowing the logic but not the language" in SYSTEM_PROMPT
    assert 'stage "implement"' in SYSTEM_PROMPT
    assert "Never write the line for them" in SYSTEM_PROMPT
