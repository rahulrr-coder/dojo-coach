"""Thin wrapper around the OpenAI client. Tests replace `complete` with a fake."""

import os
from functools import lru_cache

from openai import BadRequestError, OpenAI


class LLMNotConfigured(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _client() -> OpenAI:
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise LLMNotConfigured("OPENAI_API_KEY is not set in backend/.env")
    # OPENAI_BASE_URL is only needed when the key comes from an OpenAI-compatible
    # provider other than OpenAI itself; leave it empty for a normal OpenAI key.
    return OpenAI(
        api_key=key.strip(),
        base_url=os.getenv("OPENAI_BASE_URL") or None,
        timeout=float(os.getenv("LLM_TIMEOUT_SECONDS", "30")),
    )


def model_name() -> str:
    model = os.getenv("OPENAI_MODEL")
    if not model:
        raise LLMNotConfigured("OPENAI_MODEL is not set in backend/.env")
    return model


def reasoning_effort() -> str:
    """Less model "thinking" means faster hints. Set OPENAI_REASONING_EFFORT to
    change it, or to an empty value to leave the provider's default."""
    return os.getenv("OPENAI_REASONING_EFFORT", "low").strip()


def complete(messages: list[dict]) -> str:
    """Send chat messages and return the reply text (expected to be JSON)."""
    args = {"model": model_name(), "messages": messages, "response_format": {"type": "json_object"}}
    effort = reasoning_effort()
    try:
        response = _client().chat.completions.create(**args, **({"reasoning_effort": effort} if effort else {}))
    except BadRequestError as err:
        if not effort or "reasoning" not in str(err).lower():
            raise
        response = _client().chat.completions.create(**args)  # this model has no such setting
    return response.choices[0].message.content or ""
