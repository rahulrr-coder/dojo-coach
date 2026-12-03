# Dojo Coach: build plan for the remaining work

Written 1 Dec 2026, 4:45 PM IST. Feature freeze: **3 Dec, 3 PM IST**. Build window closes 3 Dec, 6 PM.

Each task below is self-contained so one agent session can pick it up. **Read `CLAUDE.md` first**: it has the hard rules, the API contract and the session log.

## How an agent should work on a task
1. Read `CLAUDE.md` and this file. Do only the task you were given.
2. Create the branch named in the task from the latest `main` (`git pull` first).
3. Touch only the files listed for the task. If you need to change anything else, especially the API contract or another task's files, stop and ask.
4. Keep it simple. This is a 2-day hackathon project, not a framework.
5. Before every commit: `cd extension && npm run build` (must pass) and/or `cd backend && pytest` (must pass).
6. Commit in small steps with clear messages. Push the branch and open a PR into `main`.
7. Add one line to the session log in `CLAUDE.md` describing what changed.
8. Tell the human exactly how to test it in Chrome on live Dojo.

## Parallel work and file ownership
Tasks that share files must run one after another. Safe to run at the same time:

| Lane | Tasks, in order | Files |
|---|---|---|
| A: side panel | U1 → M1 → R1 | `extension/src/sidepanel/*`, new files in `extension/src/shared/` |
| B: page reading | H1 | `extension/src/content/*` (+ one field in `extension/src/shared/messages.ts`) |
| C: backend and deploy | D1 → T1 | `backend/*`, `extension/src/shared/config.ts`, `extension/public/manifest.json`, `README.md` |

Never run two agents on the same branch or the same lane at once.

---

## U1. Side panel UI polish (highest priority)
**Branch:** `feat/extension-ui` (already exists: start from it, it has a WIP `Coach.tsx`).
**Files:** `extension/src/sidepanel/App.tsx`, `Coach.tsx`, `styles.css`.

**Goal:** the panel looks like a student product, not a debug view. The coach comes first.

The WIP `Coach.tsx` already has: a conversation thread (coach cards + student reply bubbles), level dots, an empty state, "Next hint", Enter to send, and "Try it yourself now" after level 3. Its new CSS classes have **no styles yet**: `primary`, `danger`, `empty`, `empty-title`, `thread`, `bubble`, `followup`, `try-yourself`, `dots`, `dot`, `dot on`, `card-hint`, `card-debug`.

Steps:
1. **Header strip** (top of `App.tsx`): "Dojo Coach" brand, then a compact challenge line:
   - `Challenge #N` + the first sentence (one line, ellipsis)
   - a language pill (Python / C++ / Java / JavaScript, from `snapshot.language`)
   - a test chip: "1/15" red when failing, "15/15" green when all pass, grey "Not run" when none
2. **Coach right under the header.** It's the main thing on screen.
3. **"Problem details"** as a collapsed `<details>`: statement, constraints, examples.
4. **"Failing case"** as a collapsed `<details>`, only when a visible case failed: input / expected / your output.
5. **Remove "Your code"** from the main view. It goes in the Developer section.
6. **Developer section only when `import.meta.env.VITE_SHOW_DEBUG === 'true'`**: the debug dump button, your code, the challenge ID, the "Updated" time. Add `/// <reference types="vite/client" />` or `"vite/client"` to tsconfig `types` if TypeScript complains. A normal `npm run build` must not show it.
7. **Styles:** clean, readable at a 360–420 px panel width, and works in light and dark mode (the existing CSS variables already switch).
   - One accent colour for primary buttons
   - Hint cards with a subtle left border (blue-ish for hints, red-ish for "Why did it fail?")
   - The student's replies as right-aligned bubbles
   - Level dots: three small circles, filled up to the current level
   - "Observed" badge green-ish and "Likely" amber-ish, each with a tooltip (already in the WIP)
   - Spinner while thinking
   - No emoji
8. Keep all existing behaviour: snapshot loading, the stale-build warning, tab switching.

**Done when:** on live Dojo the panel shows the header strip with a correct chip, the coach first, hints building up as a thread with the student's replies in between, and no Developer section in a normal build.

---

## M1. Attempt memory (MVP item 4)
**Branch:** `feat/extension-memory` (after U1 is merged).
**Files:** new `extension/src/shared/memory.ts`, `extension/src/sidepanel/api.ts` (only `history_summary`), `Coach.tsx`/`App.tsx` (small additions), `manifest.json` (add `"storage"` permission).

**Goal:** the coach remembers earlier attempts on the same challenge and never repeats a hint.

Data in `chrome.storage.local` under the key `dc:challenge:<challenge.id>`. Keep it small, with at most the last 10 attempts:
```ts
interface ChallengeMemory {
  id: string; title: string; language: string;
  firstSeen: number; solvedAt?: number;
  maxLevelUsed: number;            // highest hint level shown (0 = solved with no help)
  attempts: Array<{
    at: number;
    passed: number; total: number; // from the test result
    codeSnippet: string;           // first 1500 chars of the code at that run
    category?: string;             // diagnosis category if one was asked
  }>;
  hints: Array<{ at: number; mode: 'start' | 'debug'; level: number; category: string; message: string }>;
  replies: Array<{ at: number; text: string }>;
}
```

Steps:
1. `memory.ts`: `loadMemory(id)`, `saveMemory(m)`, `recordTestRun(snapshot)`, `recordHint(...)`, `recordReply(...)`, `buildHistorySummary(m)`.
2. **Record a test run** whenever the snapshot's test result changes: passed/total differ from the last one, or it's the first run. When passed === total, set `solvedAt`.
3. **Record every coach reply and every student reply.**
4. **`buildHistorySummary`** returns at most about 800 characters of plain text, for example:
   `Attempts: 1/15 → 12/15 → 14/15. Hints already given: L1 approach "notice how squares grow"; L2 debug edge_case "same element used twice". Student said: "I'll try every number".`
   Send it as `history_summary` in every request (replacing the empty string in `buildRequest`).
5. **Show the attempt trail** in the panel: a small line like "Attempts: 1/15 → 12/15 → 14/15".
6. **Never send or store anything outside `chrome.storage.local`.** No server storage (hard rule 3).

**Done when:** run tests twice with different results, ask for a hint, then ask again. The second hint builds on the first ("you already…") instead of repeating it, and the attempt trail shows both runs.

---

## R1. Cold re-solve (MVP item 5, the demo's closing moment)
**Branch:** `feat/extension-resolve` (after M1).
**Files:** new `extension/src/shared/resolve.ts`, side panel files, `extension/src/background.ts` (alarms) if needed, `manifest.json` (`"alarms"` permission if used).

**Goal:** prove the student learned it. A challenge they needed real help on comes back later with the coach switched off.

Rules:
- When a challenge is solved (`solvedAt` set) and `maxLevelUsed >= 2`, schedule a re-solve **48 hours later**. In **demo mode, 2 minutes later.**
- **Demo mode:** a toggle stored in `chrome.storage.local` (`dc:demoMode`), shown only in the Developer section, plus `VITE_DEMO_MODE=true` at build time to default it on.
- Storage: `dc:resolve:<challenge.id>` = `{ dueAt, status: 'pending' | 'passed' | 'failed', firstAttempt: { attempts, maxLevelUsed }, retry?: { attempts, passedAt } }`.

Steps:
1. **Due list:** at the top of the panel, a card "Ready for a cold re-solve: Challenge #N …" for each due item. The student opens that challenge on Dojo themselves; we never navigate or change the page.
2. **Locked coaching:** when the open challenge has a pending, due re-solve, both coach buttons are disabled, with the message "Cold re-solve: try it on your own first. Run the tests when you're ready."
3. **Result:** when the next test run on that challenge passes all tests, mark it `passed`. If it fails, mark `failed`, unlock the coach, and schedule another re-solve sooner (24 h, or 1 minute in demo mode).
4. **Comparison card:** first time = "N attempts, hint level L", this time = "M attempts, no hints", plus a one-line verdict like "Solved on your own: you've learned this pattern."
5. It's fine if re-solves are only checked when the panel is open (no notifications needed).

**Done when:** in demo mode, solve a problem using level-2 hints, wait 2 minutes, and the panel shows the re-solve card. Open the problem: the coach is locked. Pass the tests and the comparison card appears.

---

## H1. Read Dojo hints the student already opened
**Branch:** `feat/extension-opened-hints`. Can run in parallel with lane A.
**Files:** `extension/src/content/isolated.ts`, `extension/src/content/parse.ts`, `extension/src/shared/messages.ts` (add `openedHints: string[]` to the snapshot), plus a one-line change in `extension/src/sidepanel/api.ts` (`opened_hints: snapshot.openedHints ?? []`). Coordinate that line with lane A.

**Hard rule 5:** read only hints already revealed. **Never click "View Hint"** or any button. A locked or unrevealed hint shows "This hint is hidden. Would you like to view it?". Skip it.

Steps: find the Hints tab content by text ("Hint 1", "Hint 2", "Hint 3"). For each hint whose text is visible and isn't the hidden message, collect the text. The Hints tab may not be rendered unless it's selected; that's fine, just keep the last hints seen for this challenge ID.

**Done when:** open Hint 1 on Dojo yourself, then ask the coach. The request's `opened_hints` contains it (check the backend log or the Developer section), and the coach doesn't repeat it.

---

## D1. Deploy the backend
**Branch:** `feat/backend-deploy`. Lane C.
**Files:** `backend/*`, `extension/src/shared/config.ts`, `extension/public/manifest.json`, `README.md`.

Steps:
1. Add `backend/render.yaml` (or document the dashboard settings):
   - root `backend`
   - build `pip install -r requirements.txt`
   - start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Python 3.11+
   - env vars `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, set in the Render dashboard and **never committed**
2. `config.ts`: `BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:8000'`.
3. Manifest `host_permissions`: keep localhost and add the deployed origin.
4. The human creates the Render service and sets the env vars. The agent writes the steps in `README.md` under "Deploy".
5. Check that `GET <deployed>/health` works and that the extension built with `VITE_BACKEND_URL=<deployed> npm run build` gets hints on Dojo.

Note: the free tier sleeps. Open `/health` a minute before any demo.

---

## T1. Tests, README and demo prep
**Branch:** `feat/docs-tests`. Lane C, after D1.

1. **Extension tests with vitest** for the pure functions:
   - `parse.ts`: `splitSections`, `extractStatement`, `parseTestCase`, `hashText` (the countdown must not change the hash)
   - `language.ts`: `normalizeLanguage`, `languageFromPath`, `looksLikeError`
   - `api.ts` `buildRequest`: input/output format folded into `statement`, an error output going to `error_text`, level clamped to 1–3
   - `memory.ts` `buildHistorySummary` once M1 exists

   Add an `npm test` script.
2. **Root `README.md`:** what it is, a screenshot, how to run the backend, how to build and load the extension (an unmanaged Chrome profile, because Kalvium-managed profiles block unpacked extensions), architecture, privacy, tests, and the team.
3. **Monitoring evidence:** a screenshot of `/health` after a demo run, plus a few uvicorn log lines showing latency.
4. Remove any leftover TODO or debug UI that shows in a normal build.

---

## Demo script (about 5 minutes)
Use the sqrt problem (Python) and one non-Python problem.

1. **Problem (30 s):** students get stuck, Dojo's hints are the same for everyone, and ChatGPT hands over the solution.
2. **Open a Dojo workout** with the panel open. The header shows the challenge, language and "Not run".
3. **Click the icon on the starter code** → "Give it a try first": the coach waits for the student's own attempt.
4. **Write a wrong solution** (e.g. returning half of x) → **Run Tests** (1/15) → the "Stuck? I can help." popup → **Why did it fail?** → a logic diagnosis quoting the expected vs actual output. **Bigger hint**, then type a reply → the coach responds to it.
5. **Try a banned shortcut** (using the power operator) → "Constraint broken".
6. **Switch to a C++ or Java problem** and show it works there too.
7. **Fix it and pass 15/15.** The attempt trail shows the progress.
8. **Cold re-solve (demo mode):** 2 minutes later the problem comes back with the coach locked, the student passes alone, and the comparison card appears.
9. **Close (30 s):** the no-code guard and its tests, data stays on the student's machine, it's off during belt tests, `/health` monitoring, and the ask: Kalvium could install it for every student through the same admin policy it already uses for other extensions.
