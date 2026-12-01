"""Dojo Coach backend. Stores nothing: it builds the prompt, calls the model and filters the reply."""

import logging
import time
import uuid

import openai
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from . import llm  # noqa: E402
from .coach import coach  # noqa: E402
from .schemas import CoachRequest, CoachResponse  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("dojo_coach")

app = FastAPI(title="Dojo Coach", version="0.1.0")

# The extension calls from a chrome-extension:// origin; localhost is for testing.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^(chrome-extension://[a-p]{32}|http://localhost(:\d+)?|http://127\.0\.0\.1(:\d+)?)$",
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

STATS = {"requests": 0, "errors": 0, "total_ms": 0.0}


@app.middleware("http")
async def log_requests(request: Request, call_next):
    """Latency and error logging (a SolveX deliverable). Never logs student code."""
    request_id = uuid.uuid4().hex[:8]
    start = time.perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        ms = (time.perf_counter() - start) * 1000
        if request.url.path != "/health":
            STATS["requests"] += 1
            STATS["total_ms"] += ms
            if status >= 500:
                STATS["errors"] += 1
        log.info("request id=%s %s %s status=%d ms=%.0f", request_id, request.method, request.url.path, status, ms)


@app.get("/health")
def health() -> dict:
    n = STATS["requests"]
    return {
        "status": "ok",
        "requests": n,
        "errors": STATS["errors"],
        "avg_ms": round(STATS["total_ms"] / n) if n else 0,
    }


def _run(req: CoachRequest) -> CoachResponse:
    try:
        return coach(req)
    except llm.LLMNotConfigured as err:
        log.error("llm not configured: %s", err)
        raise HTTPException(status_code=503, detail=str(err)) from err
    except openai.AuthenticationError as err:
        log.error("model provider rejected the API key (401)")
        raise HTTPException(
            status_code=502,
            detail="Model provider rejected the API key (401). Check OPENAI_API_KEY in backend/.env, "
            "and set OPENAI_BASE_URL if the key is not from OpenAI.",
        ) from err
    except openai.NotFoundError as err:
        log.error("model or endpoint not found (404): %s", llm.model_name())
        raise HTTPException(
            status_code=502, detail="Model not found (404). Check OPENAI_MODEL in backend/.env."
        ) from err
    except openai.RateLimitError as err:
        log.error("rate limited or out of quota (429)")
        raise HTTPException(status_code=502, detail="Model provider rate limit or quota reached (429).") from err
    except openai.APIConnectionError as err:
        log.error("could not connect to the model provider")
        raise HTTPException(status_code=502, detail="Could not connect to the model provider.") from err
    except Exception as err:  # model or network failure
        log.exception("coaching failed")
        raise HTTPException(status_code=502, detail="The coach could not reach the model. Try again.") from err


@app.post("/coach", response_model=CoachResponse)
def coach_endpoint(req: CoachRequest) -> CoachResponse:
    return _run(req)


@app.post("/diagnose", response_model=CoachResponse)
def diagnose_endpoint(req: CoachRequest) -> CoachResponse:
    req.mode = "debug"
    return _run(req)
