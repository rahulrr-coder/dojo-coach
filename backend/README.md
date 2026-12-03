# Dojo Coach backend

FastAPI service that turns a Dojo snapshot into one coaching reply. It never stores student code or history, and every reply passes a no-code guard before it is returned.

## Run locally

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env    # then set OPENAI_API_KEY and OPENAI_MODEL
uvicorn app.main:app --reload --port 8000
```

Check it: open http://localhost:8000/health. Interactive API docs: http://localhost:8000/docs.

To deploy, see the "Deploy" section in the root `README.md` (start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, plus the same environment variables on the host).

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | Status, request count, error count, average latency |
| POST | `/coach` | Coaching reply for `mode` "start" or "debug" |
| POST | `/diagnose` | Same as `/coach` but always in debug mode |

Request and response follow the API contract in `CLAUDE.md`. In start mode the reply's `category` is `approach`. v3 adds optional request fields `site`, `phase` and `skill_level` and response fields `phase` (always the requested one) and `phase_done` (start mode only; never in `build`). In start mode the no-code guard also blocks technique names in the `understand` and `brute_force` phases at every level and in `optimise` at level 1.

## How a reply is made

1. `prompts.py` builds the prompt from the challenge, code, latest test run, history summary and the student's reply.
2. `llm.py` calls OpenAI in JSON mode.
3. `coach.py` validates the JSON. If it is invalid, or `guard.py` finds code in it, the model is asked once more. If it fails again, a safe fallback question is returned.
4. Every request is logged with its latency and status. Student code is never logged.

## Tests

```bash
cd backend && pytest
```

The tests mock the model, so they need no API key.
