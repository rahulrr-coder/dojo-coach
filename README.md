# Dojo Coach

**Team Fable · Kalvium SolveX 2026**

A browser extension that coaches Kalvium students on Dojo coding problems without ever giving them the code.

## The problem

Students get stuck on Dojo problems. They don't know how to start, and failed tests don't tell them why. Dojo's built-in hints are the same for everyone, so many students paste the problem into ChatGPT and copy the solution, which teaches them nothing.

## Our solution

Dojo Coach sits next to the Dojo editor. It reads the problem, the student's code and their test results, then guides them step by step:

- **Understands the challenge:** reads the problem, constraints, examples, the student's code and the latest test result automatically. No copy-pasting into a chatbot.
- **Coaches in 3 levels:** a nudge, then the approach, then a reasoning breakdown. It never writes code, even at the last level.
- **Explains failures:** sorts each failure into syntax, runtime, logic, edge case, efficiency, constraint violation or unknown, and says what it actually saw versus what it suspects.
- **Remembers attempts:** keeps each attempt on the student's own computer so it builds on earlier hints instead of repeating them.
- **Cold re-solve:** problems a student needed real help with come back 48 hours later with the coach switched off, to show whether they learned the pattern.

## How it works

```text
Dojo page (problem, Monaco editor, test results)
        │
        ▼
Extension (content script → sidebar → local storage)
        │
        ▼
Backend (FastAPI: coaching prompts + no-code guard)
        │
        ▼
Hosted LLM
```

Student code and history stay in the browser's local storage. The backend forwards requests to the model and filters replies, and stores nothing.

## Status

Building during SolveX, 30 Nov – 3 Dec 2026. Setup and run instructions will be added as the extension and backend come together.

## Run the extension (Milestone 1: page reader, no AI yet)

Needs Node 20+ and Chrome 116+.

```bash
cd extension
npm install
npm run build      # outputs extension/dist
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension/dist` folder.
3. Open a challenge on `https://kalvium.community/dojo/...` (reload the tab if it was already open).
4. Click the Dojo Coach toolbar icon (pin it from the puzzle-piece menu). The side panel shows the challenge title, the start of the statement, your live code and the latest test result.

After changing code, run `npm run build` again, click the reload icon on the extension card, then reload the Dojo tab.

## Deploy

The backend runs anywhere that can run `uvicorn`. These steps use Render (free tier). The OpenAI key lives only in the host's environment variables: never commit it and never put it in the extension.

1. Push the repo to GitHub, then in Render choose **New > Web Service** and connect `rahulrr-coder/dojo-coach`.
2. Settings:
   - **Root Directory:** `backend`
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
   - Environment variable `PYTHON_VERSION` = `3.11.9`
   (`backend/render.yaml` has the same settings if you prefer a Blueprint.)
3. Under **Environment**, add `OPENAI_API_KEY` and `OPENAI_MODEL`. Add `OPENAI_BASE_URL` only if the key is from an OpenAI-compatible provider other than OpenAI.
4. Deploy, then open `https://<your-service>.onrender.com/health`. You should see `{"status":"ok",...}`.
5. Build the extension against it, then reload it in `chrome://extensions`:

```bash
cd extension
VITE_BACKEND_URL=https://<your-service>.onrender.com npm run build
```

The manifest already allows any `https://*.onrender.com` backend. If you host somewhere else, add that origin to `host_permissions` in `extension/public/manifest.json`.

The free tier sleeps after a while with no traffic, and the first request then takes up to a minute. Open `/health` a minute before any demo. Logs (latency and status per request, never student code) are in the Render dashboard under **Logs**.

## Team

Team Fable
