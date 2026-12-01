"""Thin wrapper around the OpenAI client. Tests replace `complete` with a fake."""

import os
from functools import lru_cache

from openai import OpenAI


class LLMNotConfigured(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _client() -> OpenAI:
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise LLMNotConfigured("OPENAI_API_KEY is not set in backend/.env")
    return OpenAI(api_key=key, timeout=float(os.getenv("LLM_TIMEOUT_SECONDS", "30")))


def model_name() -> str:
    model = os.getenv("OPENAI_MODEL")
    if not model:
        raise LLMNotConfigured("OPENAI_MODEL is not set in backend/.env")
    return model


def complete(messages: list[dict]) -> str:
    """Send chat messages and return the reply text (expected to be JSON)."""
    response = _client().chat.completions.create(
        model=model_name(),
        messages=messages,
        response_format={"type": "json_object"},
    )
    return response.choices[0].message.content or ""
