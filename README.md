# Dojo Coach

**Team Fable · Kalvium SolveX 2026**

A browser extension that coaches students on coding problems without ever giving them the code. Built for Kalvium's Dojo, and now also on **LeetCode** and **HackerRank**, with a skin for each site.

## The problem

Students get stuck on Dojo problems. They don't know how to start, and failed tests don't tell them why. Dojo's built-in hints are the same for everyone, so many students paste the problem into ChatGPT and copy the solution, which teaches them nothing.

## Our solution

Dojo Coach sits next to the Dojo editor. It reads the problem, the student's code and their test results, then guides them step by step:

- **Understands the challenge:** reads the problem, constraints, examples, the student's code and the latest test result automatically. No copy-pasting into a chatbot.
- **Thinking ladder:** in start mode the coach walks the student through five phases in order: *understand → brute force → optimise → plan → build*. It asks for the brute force first and celebrates it before talking about anything faster. A phase opens only when the student has shown the previous one in their own words. "Bigger hint" goes deeper inside the current phase (levels 1 to 3) and never jumps ahead. A small 5-step bar shows where they are. "Why did it fail?" keeps its own 3 levels.
- **Skill level:** the student picks Beginner, Intermediate or Advanced on first open (changeable in the profile). It changes how the coach talks (plain words and small steps for Beginner, short replies for Advanced), never what it gives away. It never writes code at any level. A proven problem-solving method (UMPIRE) guides each hint behind the scenes, without lecturing the student about it.
- **Three sites, one coach:** Dojo, LeetCode (`leetcode.com/problems/*`) and HackerRank (`hackerrank.com/challenges/*/problem`). Each site is a small adapter that fills the same snapshot, so the panel, memory, coaching and backend don't care which site it is. Each site gets its own skin (palette, icon, scan, name: Dojo Coach, LeetCode Coach, HackerRank Coach; no site logos). Only practice pages are touched: tests, contests and assessments are left completely alone.
- **Profile:** display name, skill level, sign in / sign out and problems solved per platform.
- **Helps with the language:** a student who knows the logic but can't write it in Python, C++, Java or JavaScript gets the right construct named and explained in words, never the line itself.
- **Explains failures:** sorts each failure into syntax, runtime, logic, edge case, efficiency, constraint violation or unknown, and says what it actually saw versus what it suspects.
- **Remembers attempts and the conversation:** keeps each attempt and the coach conversation on the student's own computer, so it builds on earlier hints and the chat is still there after switching tabs or sites.
- **Teach me in my own AI:** a button copies a tutoring prompt (one question at a time, never code, even if asked) to paste into ChatGPT, Gemini, Claude or any assistant. No backend call and no key needed.
- **Cold re-solve:** problems a student needed real help with come back 48 hours later with the coach switched off, to show whether they learned the pattern.

## How it works

Dojo Coach is Dojo's **support wheels**: it shows up right inside the workout, reads the page itself, points at the spot without ever writing code, steps back so the student writes the fix, and is built to come off (the cold re-solve proves it did).

1. **Icon.** On any practice page (a Dojo workout, a LeetCode problem, a HackerRank challenge) a small icon appears at the top-right corner of the editor. No toolbar or menu needed. **Try it first:** help stays off until the student has written their own code and run the tests with it; when that run fails, a "Stuck? I can help." popup appears.
2. **Sweep.** The first click on a challenge plays a short scan: a grid, a sweeping band and corner brackets lock onto the problem, your code and the test result, with a small log of what was read. Later opens skip it.
3. **Panel.** A frosted panel grows out of the icon. One main action: "Why did it fail?" after a fresh failing run, otherwise "Get a hint".
4. **Thinking.** While the coach works, a terminal-style log lists real facts the extension already has (the compiler line, the failing case, earlier hints). It never shows the model's reasoning.
5. **Answer.** The reply types out, with a gold "YOUR MOVE" box holding the question. The student can reply, ask for a bigger hint, or tap **"I'll fix it myself"**.
6. **Your turn.** The panel shrinks into a small pill at the editor's corner. The editor stays fully usable. When the next test run lands, the panel reopens by itself.
7. **Solved.** A win screen with the real score, hints used, runs, "0 lines from the coach", the skill the student practised, and the cold re-solve note.

The Chrome **toolbar icon** toggles the same overlay. The Chrome **side panel** still works as a fallback and renders the same app.

```text
Dojo page (problem, Monaco editor, test results)
        │
        ▼
Extension (content scripts → in-page overlay / side panel → local storage)
        │
        ▼
Backend (FastAPI: coaching prompts + no-code guard)
        │
        ▼
Hosted LLM
```

Student code and history stay in the browser's local storage. The backend forwards requests to the model and filters replies, and stores nothing. A **local backend is enough for SolveX**: no deployment is needed (the organisers accepted a local demo).

## Screenshot

![Dojo Coach side panel on a failing run](docs/screenshot.png)

*The side panel on a failing run: header with challenge, language and test chip, then the coach. (The coach replies in this picture are sample text.)*

## Run it

You need Node 20+, Python 3.11+ and Chrome 116+.

### 1. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env    # then set OPENAI_API_KEY and OPENAI_MODEL
uvicorn app.main:app --reload --port 8000
```

Check `http://localhost:8000/health`. To use a hosted backend instead, see **Deploy** below.

### 2. Extension

```bash
cd extension
npm install
npm run build      # outputs extension/dist
```

1. Use a Chrome profile that is **not** managed by Kalvium. Managed profiles block unpacked extensions.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick `extension/dist`.
3. Open a coding workout at `https://kalvium.community/dojo/workout/...` (reload the tab if it was already open).
4. Click the Dojo Coach icon at the editor's top-right corner (or the toolbar icon, pinned from the puzzle-piece menu) to open the overlay. The side panel is also available from Chrome's side-panel menu.

After changing code, run `npm run build` again, click the reload icon on the extension card, then reload the Dojo tab. The extension only runs on coding workouts, never on the belt test.

Build options (environment variables for `npm run build`):

| Variable | Effect |
|---|---|
| `VITE_BACKEND_URL` | Backend to call (default `http://localhost:8000`) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Accounts and sync (put them in `extension/.env`, see `extension/.env.example`). The public **anon** key only, never `service_role`. Without them the profile stays a local stub |
| `VITE_DEMO_MODE=true` | Cold re-solve comes back after 2 minutes instead of 48 hours; a small **skin switcher** in the panel cycles the Dojo / LeetCode / HackerRank skins live on any page; the console **probe** is on (see `docs/TESTING.md`). For the showcase and demo video; fixed at build time |

## Features

- **Challenge reading:** problem, constraints, examples, language, the code in the editor and the latest test result, including when Dojo switches challenge without changing the URL.
- **Coaching depth:** three levels inside each ladder phase (and in debug mode). The student can reply and the next hint adapts. The backend rejects any reply containing code (Python, C++, Java and JavaScript).
- **Failure diagnosis:** syntax, runtime, logic, edge case, efficiency, constraint violation or unknown, each marked *observed* (seen on the page) or *likely* (a hypothesis).
- **Attempt memory:** per challenge, kept locally. A short summary goes with each request so hints don't repeat.
- **Hints:** only hints the student has already opened are read (Dojo, and LeetCode toggles that are already open). The extension never clicks anything on the page.
- **Cold re-solve (Dojo only):** a challenge that needed level 2 or 3 help returns after 48 hours with the coach locked. A comparison card shows first time vs this time.

## Web app

A small website, in `web/`, where a student signs in with the **same account the extension uses** and sees and edits their own profile and progress (`docs/PLAN-web.md`).

- **Progress:** problems solved on Dojo, LeetCode and HackerRank; a by-language table (solved, solved on your own, hints per problem, deepest hint level on average); recent solves, newest first, with site and language filters.
- **Profile:** display name and skill level (Beginner / Intermediate / Advanced). The extension uses the new skill level the next time its panel opens.
- **Delete my progress** removes your solved rows and profile row. Your sign-in account stays (deleting it needs a key that never goes in a browser): ask the team for a full account deletion.
- **Sign in / Create account / Sign out** with email and password. Password reset by email is not built yet: ask the team.

Run it:

```bash
cd web && npm install
```

Copy `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `extension/.env` into `web/.env` (git-ignored; see `web/.env.example`), then:

```bash
npm run dev
```

`npm test` runs the unit tests and `npm run build` makes a static build in `web/dist/`.

What is stored: exactly what the extension already syncs (see Privacy): the profile (display name, skill level) and one row per solved problem (site, problem id, title, when, language, hints used, deepest hint level, solved without hints, runs, time to solve). Never code, hints' text or coach replies. The web app has no server of its own; it talks only to Supabase, with the public anon key, and row-level security limits every read and write to your own rows.

## Squads and leaderboards

The web app has a **Squads** tab. Create a squad and share its 6-letter code, or join with someone else's code (up to 50 members, 10 squads owned per student). Each squad has a leaderboard, and there is an optional global top 20 (off by default: turn on "Show my name and points on the global board").

Each problem counts once: 3 points if solved on your own, 2 with a light hint, 1 with a level 2 hint, 0.5 with level 3. It rewards solving on your own, not using hints. Other students see only your display name and scores, never problems, code or emails.

Setup: run `supabase/migrations/20261204_squads.sql` once in the Supabase SQL editor.

## Kalvium mentor dashboard

Accounts with a `@kalvium.community` or `@kalvium.com` email get a **Mentors** tab ("Dojo Coach for Kalvium"). Only Kalvium accounts can create squads (students still join with a code). A mentor sees, for squads they own: members, solves this week, share solved on their own, and per member display name, points, solved, on your own, per-site counts (Dojo, LeetCode, HackerRank) and last active, with an "inactive 7+ days" marker and Remove member. Never code, chats, emails or problem titles. The tab is only hidden for other users; the database enforces access (`is_kalvium()`, squad ownership).

Setup: run `supabase/migrations/20261204_kalvium_mentors.sql` once in the Supabase SQL editor, after the squads migration. It also makes `create_squad` Kalvium-only.

Mentors can also add an optional **invite list** to a squad (student emails, one per line or comma-separated, up to 200). With a list, joining needs both the code and a Google-verified email on the list; with no list, the code alone works. The emails are stored only for that squad and shown only to its owner, each marked Joined or Not joined yet. Setup: run `supabase/migrations/20261204_squad_invites.sql` once, after the mentors migration.

## Privacy

- Code, test results and attempt history live in `chrome.storage.local` in the student's browser.
- Each coaching request sends the current challenge text, code, latest test result and a short history summary to the backend, which forwards it to the model. The backend stores nothing and does not log student code.
- **Accounts (v3):** with the two Supabase variables set, students sign in with email + password, and only this leaves the browser: the profile (display name, skill level) and, per solved problem, the site, problem id, title, when it was solved, the language, how many hints and the deepest hint level used, whether it was solved without hints, the number of runs and the time to solve. Never code, hints' text, coach replies, threads or attempt history. Row-level security means a student can only read and write their own rows. `toSyncable` and `toSyncableProfile` in `extension/src/shared/auth.ts` are the only way data reaches Supabase, and Supabase is loaded only by the panel, never by the content scripts on the coding page. Sync failures (offline) are logged and never stop coaching. Without the variables, sign-in is a local stub and nothing leaves the browser.
- There are no API keys in the extension. All model calls go through the backend.
- **Copy prompt for my AI** puts a teaching prompt on the clipboard (problem, your code, latest test result, hints seen). Nothing is sent anywhere by the extension: you choose whether to paste it into another assistant, and that assistant's own privacy rules then apply.

## Tests

```bash
cd backend && pytest        # no-code guard, response format, language handling (model mocked)
cd extension && npm test    # page parsing, language detection, request building, memory, cold re-solve,
                            # thinking log, skills and win screen, overlay geometry, LAYOUT validator, prefetch,
                            # thinking ladder, profile and auth stub, skins, site adapters (fixtures), probe
```

## Monitoring

The backend logs the latency and status of every request (never student code) and `GET /health` reports request count, error count and average latency. Evidence from a demo run goes in `docs/monitoring/`.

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

Team Fable: Vishal (`extension/`) and Rahul (`backend/`).
