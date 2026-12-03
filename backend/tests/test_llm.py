"""The reasoning-effort setting sent to the model provider (no network)."""

from types import SimpleNamespace

import httpx
import openai
import pytest

from app import llm


def _bad_request(message: str) -> openai.BadRequestError:
    response = httpx.Response(400, request=httpx.Request("POST", "http://test"))
    return openai.BadRequestError(message, response=response, body=None)


def _fake_client(monkeypatch, error: str | None = None) -> list[dict]:
    calls: list[dict] = []

    def create(**kwargs):
        calls.append(kwargs)
        if error and "reasoning_effort" in kwargs:
            raise _bad_request(error)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="{}"))])

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(llm, "_client", lambda: client)
    monkeypatch.setenv("OPENAI_MODEL", "test-model")
    monkeypatch.delenv("OPENAI_REASONING_EFFORT", raising=False)
    return calls


def test_low_effort_by_default(monkeypatch):
    calls = _fake_client(monkeypatch)
    llm.complete([])
    assert calls[0]["reasoning_effort"] == "low"


def test_empty_setting_sends_nothing(monkeypatch):
    calls = _fake_client(monkeypatch)
    monkeypatch.setenv("OPENAI_REASONING_EFFORT", "")
    llm.complete([])
    assert "reasoning_effort" not in calls[0]


def test_retries_without_it_when_the_model_rejects_it(monkeypatch):
    calls = _fake_client(monkeypatch, error="Unsupported parameter: 'reasoning_effort'")
    assert llm.complete([]) == "{}"
    assert len(calls) == 2 and "reasoning_effort" not in calls[1]


def test_other_bad_requests_still_fail(monkeypatch):
    _fake_client(monkeypatch, error="context length exceeded")
    with pytest.raises(openai.BadRequestError):
        llm.complete([])
