# Dojo Coach

**A coding coach that never writes your code.** It sits beside the editor on Kalvium's Dojo, LeetCode and HackerRank, reads the problem and your failing test, and asks the one question that gets you moving.

Team Fable (Rahul R R and Vishal M) · Kalvium SolveX 2026 · Web app: **[dojo-coach.netlify.app](https://dojo-coach.netlify.app)**

![Dojo Coach web app landing page](docs/screenshots/web-landing.png)

## Screenshots

### Extension

| Coaching on a failing run (LeetCode) | Solved screen (HackerRank) |
|---|---|
| ![LeetCode Coach explaining a wrong answer and asking the student a question](docs/screenshots/leetcode-coach.png) | ![HackerRank Coach win screen: 1/1, hints used, runs, 0 lines from the coach](docs/screenshots/hackerrank-solved.png) |
| The coach names what it saw on the failing test. "Your move" holds the question, and **I'll fix it myself** hands the editor back. | Score, runs, time to solve and **0 lines of code from the coach**. Each site has its own skin. |

### Web app ([dojo-coach.netlify.app](https://dojo-coach.netlify.app))

![Progress: problems solved, belt of solves on your own vs with hints, counts per site, by-language stats and recent solves](docs/screenshots/web-progress.png)

| Squad leaderboard | Kalvium mentor dashboard |
|---|---|
| ![Squad leaderboard with points, solved and solved on your own per member](docs/screenshots/web-squad-leaderboard.png) | ![Mentor view of a cohort squad: points, this week, solved, on your own, per-site counts, last active and an inactive 7+ days flag](docs/screenshots/web-mentor-dashboard.png) |
| Join with a 6-letter code. Points reward solving on your own (3) over hints (2, 1, 0.5). | Kalvium Google accounts see their cohort: solves per site, last active, and who has gone quiet for 7+ days. Never code or chats. |

*Squad and mentor screenshots use demo students.*

## The problem

Students get stuck on DSA problems. They don't know how to start, and a failed test doesn't tell them why. Dojo's built-in hints are the same for everyone, so many students paste the problem into ChatGPT and copy the answer, which teaches them nothing. Dojo belts gate placements, so that habit costs them later.

## What it does

- **Try it first.** Help stays off until you've written your own code and run it. When a run fails, a small "Stuck? I can help." popup appears on the editor.
- **Thinking ladder.** In start mode the coach walks you through five steps in order: *understand → brute force → optimise → plan → build*. A step opens only when you've explained the previous one in your own words. "Bigger hint" appears only after you reply, goes deeper inside the current step and never skips ahead.
- **Why did it fail?** It reads the real failing test (input, expected output, your output, the compiler message). Each finding is marked *observed* (seen on the page) or *likely* (a guess), and it never claims to know hidden tests. The finding comes first, one sentence per line, with `line N` highlighted in red.
- **Never writes code.** The backend checks every reply for code in Python, C++, Java and JavaScript. If it finds any, it asks the model again, and after a second failure you get a question instead.
- **Talks at your level.** Beginner, Intermediate or Advanced changes how the coach talks, never what it gives away. A student who knows the logic but not the syntax gets the construct named and explained in words.
- **Three sites, one coach.** Dojo, LeetCode (`/problems/*`) and HackerRank (`/challenges/*/problem`), each with its own colours (Dojo red, LeetCode yellow, HackerRank green) and no site logos. Tests, contests, assessments and the Dojo belt test are left completely alone.
- **Remembers you.** Attempts and the conversation stay on your computer, so hints build on each other and nothing repeats after switching tabs.
- **Copy prompt for another AI.** Copies a no-code tutoring prompt to paste into ChatGPT, Gemini or Claude, so even your other AI coaches instead of solving.
- **Cold re-solve (Dojo).** Problems you needed real help with come back 48 hours later with the coach switched off.
- **Accounts and the web app.** Sign in with Google or email to keep your solves across computers, then see your belt, stats by site and language, squads and leaderboards at [dojo-coach.netlify.app](https://dojo-coach.netlify.app). Kalvium mentors get a dashboard for their cohort squads.

## How it works

1. **Icon.** On a practice page a small icon sits at the editor's top-right corner. The Chrome toolbar icon toggles the same panel.
2. **Scan.** The first open plays a short scan in the site's colour that locks onto the problem, your code and the test result.
3. **Panel.** One main action: **Why did it fail?** after a failing run, otherwise **Get a hint**. While it thinks, a log lists real facts the extension already has (never the model's reasoning).
4. **Your move.** The reply types out with a question for you. Reply, ask for a bigger hint, or tap **I'll fix it myself**.
5. **Your turn.** The panel shrinks to a pill so the editor is fully yours. **Esc** does the same. The pill pulses when the next run lands.
6. **Solved.** A win screen with the real score, hints, runs, time to solve and the skill you practised. Signed in, the solve syncs to your account.

On HackerRank the coach can't read the editor (HackerRank blocks extensions from it), so it unlocks after your first run and coaches from the problem and the test output.

```text
Practice page (problem, editor, test results)
        │  content scripts, one adapter per site
        ▼
Extension panel ── chrome.storage.local (code, threads, attempts)
        │                    └── Supabase (profile + solve records only, RLS)
        ▼
Backend (FastAPI: prompts + no-code guard, stores nothing)
        │
        ▼
Hosted LLM                       Web app (Netlify) ── Supabase
```

A local backend is enough for the SolveX demo.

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
3. Open a practice page (a Dojo workout, a LeetCode problem or a HackerRank challenge; reload the tab if it was already open).
4. Click the coach icon at the editor's top-right corner (or the toolbar icon, pinned from the puzzle-piece menu) to open the overlay. The side panel is also available from Chrome's side-panel menu.

After changing code, run `npm run build` again, click the reload icon on the extension card, then reload the problem tab. The extension only runs on practice pages, never on tests, contests or the belt test.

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
- **Sign in** with Google or with email and password, the same account as the extension. Password reset by email is not built yet: ask the team.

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
- **Accounts:** with the two Supabase variables set, students sign in with Google or email + password, and only this leaves the browser: the profile (display name, skill level) and, per solved problem, the site, problem id, title, when it was solved, the language, how many hints and the deepest hint level used, whether it was solved without hints, the number of runs and the time to solve. Never code, hints' text, coach replies, threads or attempt history. Row-level security means a student can only read and write their own rows. `toSyncable` and `toSyncableProfile` in `extension/src/shared/auth.ts` are the only way data reaches Supabase, and Supabase is loaded only by the panel, never by the content scripts on the coding page. Sync failures (offline) are logged and never stop coaching. Without the variables, sign-in is a local stub and nothing leaves the browser.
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

Team Fable: Vishal M (`extension/`) and Rahul R R (`backend/`), for Kalvium SolveX 2026.
