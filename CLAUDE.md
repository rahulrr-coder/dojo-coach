# Dojo Coach: project rules

Read this at the start of every session. It is the source of truth for what we are building. If a request conflicts with it, point that out before writing code.

## What we're building
A browser extension (plus a small backend) that coaches Kalvium students on Dojo coding problems **without ever giving them code**. Team Fable, Kalvium SolveX 2026.

- Submission (extended): **4 Dec 2026, 10 AM IST**. Showcase: 4 Dec, live pitch on Google Meet plus a recorded demo video.
- No new features after **4 Dec, 6 AM IST**. After that, only fixes, tests, README and the demo video.
- **Current work: the v2 overlay redesign in `docs/REDESIGN.md` (tasks V1–V9), tested with `docs/TESTING.md`.**

## Hard rules (never break)
1. **Never show code or the full solution to the student**, at any hint level. The backend must run a guard that rejects model replies containing code.
2. **Diagnose from evidence.** Label every diagnosis as `observed` (seen on the page) or `likely` (a hypothesis). Never claim to know hidden test cases.
3. **Student data stays local.** Code and attempt history live in the extension's local storage. The backend stores nothing.
4. **No API keys in the extension.** All model calls go through the backend.
5. **Don't read Dojo hints the student hasn't opened.** Only use hints already revealed.
6. **All four Dojo languages:** Python, C++, Java and JavaScript (Node.js). The no-code guard must block code in every one of them.

## MVP scope (must have)
1. **Challenge reading:** title, statement, I/O format, constraints (including banned operations), examples, language, current code from Monaco, latest test result (passed/total, visible input/expected/actual, error text). Detect challenge changes even when the URL doesn't change.
2. **3-level coaching:** 1 nudge, 2 approach, 3 reasoning breakdown. The student can reply, and the next hint adapts to the reply.
3. **Failure diagnosis:** categories `syntax`, `runtime`, `logic`, `edge_case`, `efficiency`, `constraint_violation`, `unknown`. Unknown asks for more evidence instead of guessing.
4. **Attempt memory:** per challenge, store code snapshot, test run, diagnosis, hints shown and student replies. Send a short summary (not full history) to the backend so hints don't repeat.
5. **Cold re-solve:** a challenge that needed level 2 or 3 help comes back after 48 hours, with coaching locked until the student attempts it alone. Compare with the first time. A demo mode uses 2 minutes instead of 48 hours.
6. **SolveX deliverables:** backend with `/health`, latency and error logging (a local backend is fine: the organisers accepted a local demo, no deployment needed), pytest tests (guard and response format), README, backup demo video.

## Out of scope (do not build)
Dashboards, mentor views, accounts, a cloud database, leaderboards, points, streaks, BYOK, coding sites other than Dojo, RAG or vector DBs, fine-tuning, a Web Store release. If one of these seems needed, ask first.

## API contract (extension ↔ backend)
Request:
```json
{
  "challenge": {"id": "", "title": "", "statement": "", "constraints": "", "examples": "", "language": "python", "opened_hints": []},
  "code": "",
  "test_run": {"passed": 0, "total": 0, "visible_input": "", "expected_output": "", "actual_output": "", "error_text": ""},
  "history_summary": "",
  "mode": "start | debug",
  "level": 1,
  "student_reply": ""
}
```
Response:
```json
{"category": "", "evidence": "observed | likely", "message": "", "question": "", "level": 1, "stage": "understand | match | plan | implement | review | evaluate"}
```
`challenge.language` is one of `python`, `cpp`, `java`, `javascript` (the backend also accepts aliases like `C++` or `nodejs` and normalises them; anything else is a 422). Response `category` can also be `approach` in start mode. `stage` is the UMPIRE step the hint teaches (Understand, Match a known pattern, Plan, Implement, Review, Evaluate); the backend rejects and retries a reply without a valid `stage`, and the fallback reply uses `understand`.

Change this contract only when both teammates agree, and update this file in the same commit.

## Tech stack (decided 1 Dec 2026)
- **Browser:** Chrome, Manifest V3, installed with "Load unpacked". Firefox is not a target for the MVP.
- **Extension:** React + TypeScript + Vite.
  - The UI is an **in-page overlay** on Dojo workouts (v2, `docs/REDESIGN.md`): an auto icon, a scan animation and a frosted panel that embeds the app page in an iframe inside a shadow root. The Chrome **side panel** (`chrome.sidePanel`) renders the same app as a fallback.
  - Two content scripts on `kalvium.community/dojo/*`: one in the `MAIN` world reads Monaco (`window.monaco`) and posts the code with `window.postMessage`; one in the isolated world reads the DOM, listens for those messages, watches changes with a MutationObserver, and forwards everything to the side panel.
  - Storage: `chrome.storage.local`.
- **Backend:** Python 3.11+, FastAPI, Pydantic, `openai` SDK, pytest. The OpenAI key lives only in the backend `.env` (never committed). Model name comes from an env variable.
- **Hosting:** not needed for SolveX (local demo). Still keep the backend deployable anywhere (a `requirements.txt`, port from `$PORT`, CORS open to the extension).

## Team and ownership
- **Vishal (`vishalm342`):** `extension/`: content scripts, side panel, local storage, cold re-solve.
- **Rahul (`rahulrr-coder`):** `backend/`: FastAPI, prompts, no-code guard, diagnosis, tests, deployment.
- Work on feature branches (`feat/extension-...`, `feat/backend-...`) and merge to `main` with a pull request. Stay inside your own folder; the API contract is the only shared piece.

## Architecture
- `extension/`: content script (reads the Dojo DOM and Monaco), sidebar UI, local storage, cold re-solve scheduler
- `backend/`: FastAPI with `POST /coach`, `POST /diagnose`, `GET /health`; prompt builder; no-code guard; one hosted LLM
- Data model (local storage): `CHALLENGE`, `ATTEMPT`, `TEST_RUN`, `HINT`, `RESOLVE`

## Dojo page notes (verified 29 Nov 2026)
- The editor is Monaco and is reachable through `window.monaco.editor.getModels()[0].getValue()` in the page context. A content script needs a page-injected script to read it.
- The test result banner text reads like "You have passed 8/15 tests". Each test case has its own tab; visible cases show Input, Expected Output and Output; hidden cases show "This is a hidden test case".
- The Hints panel has Hint 1–3, unlocked in order, each behind a "View Hint" button.
- Known Dojo issue: the empty-input test can crash inside Dojo's own starter code (`input()` on a missing line). Use it as a demo example and treat such errors as possibly not the student's fault.

## Task list
Active: the v2 redesign tasks V1–V9 in `docs/REDESIGN.md`; test with `docs/TESTING.md`. Earlier tasks (U1, M1, R1, H1, D1, T1, all done) are in `docs/PLAN.md`, with files, steps and done-criteria for each. An agent given a task ID should read that section and follow "How an agent should work on a task".

## Working agreements
- Keep the code simple. Choose the plainest approach that works by the deadline.
- Every backend change keeps `pytest` passing.
- Commit small, with clear messages.
- When unsure about scope, ask instead of building.

## Session log
Add one dated line per session for decisions or changes in direction (newest last).
- 2026-12-01: Scope finalised (5 capabilities + SolveX deliverables). Repo created. README pushed.
- 2026-12-01: Stack decided: Chrome MV3, React + TS + Vite extension with a side panel, FastAPI + OpenAI backend. Hosting TBD. Vishal owns extension/, Rahul owns backend/.
- 2026-12-01: Extension Milestone 1 on `feat/extension-dojo-reader` (page reader, no AI). Content scripts match `kalvium.community/*` and act only on `/dojo` paths, because in-app navigation to Dojo doesn't reload the page and a `/dojo/*` match would miss it. Monaco is read by a 500 ms poll. Title/statement selectors are unverified heuristics in `extension/src/content/isolated.ts`.
- 2026-12-01: Backend skeleton on `feat/backend-skeleton`: /health, /coach, /diagnose, no-code guard with one retry then a safe fallback, latency logging, 23 pytest tests (model mocked). Start mode uses category `approach`.
- 2026-12-01: Extension coaching on `feat/extension-coaching`: content scripts and the Monaco poller act only on `/dojo/workout` paths (belt test untouched); side panel calls `POST /coach` / `POST /diagnose` at `BACKEND_URL` (`extension/src/shared/config.ts`, now `http://localhost:8000`); `buildRequest` puts input/output format into `statement` and a `Traceback` output into `error_text`. `opened_hints` and `history_summary` are still sent empty.
- 2026-12-01: Multi-language support on `feat/multi-language` (all 4 Dojo languages). Extension: language comes from Monaco's `getLanguageId()`, then the workout URL (`/dojo/workout/<lang>`), else `python` (`extension/src/shared/language.ts`); error output in any language (traceback, Java exception, compiler error, JS error) goes to `error_text`. Backend: `language` validated and normalised, prompt names the language and its pitfalls, guard blocks C++/Java/JS code too (58 tests). The URL segments for non-Python workouts are not verified on live Dojo yet.
- 2026-12-01: Added `docs/PLAN.md` with the remaining tasks and the demo script. Coach thread UI parked as WIP on `feat/extension-ui` (task U1).
- 2026-12-01: U1 on `feat/extension-ui`: side panel polish. Header strip (challenge, language pill, test chip), coach first, collapsed Problem details and Failing case, thread/bubble/level-dot styles, light and dark. Developer section (debug dump, code, ID, updated time) only when built with `VITE_SHOW_DEBUG=true`.
- 2026-12-01: D1 on `feat/backend-deploy`: `backend/render.yaml` + "Deploy" steps in README (no keys committed). `BACKEND_URL` now comes from `VITE_BACKEND_URL` (default localhost:8000); manifest allows `https://*.onrender.com/*`. The human creates the Render service and sets the env vars.
- 2026-12-01: M1 on `feat/extension-memory`: per-challenge attempt memory in `chrome.storage.local` (`dc:challenge:<id>`, `extension/src/shared/memory.ts`), attempt trail in the panel, ~800-char `history_summary` sent with every request. Added `storage` permission.
- 2026-12-01: H1 on `feat/extension-opened-hints`: the content script reads only hints already revealed in Dojo's Hints panel (never clicks "View Hint"), keeps them per challenge, and sends them as `opened_hints`. Keeps the challenge ID stable while the Hints tab is shown. Hints-panel DOM is unverified on live Dojo.
- 2026-12-01: R1 on `feat/extension-resolve`: cold re-solve (`extension/src/shared/resolve.ts`, `dc:resolve:<id>`). Solved with hint level >= 2 comes back after 48 h (demo mode: 2 min; retry 24 h / 1 min). Due card, locked coach, first-time vs this-time comparison card. Demo mode: `VITE_DEMO_MODE=true` default, toggle in the Developer section. Checked only while the panel is open.
- 2026-12-01: T1 on `feat/docs-tests`: vitest suite (`npm test`, 39 tests: parse, language, buildRequest, memory, resolve), full README (run, build options, features, privacy, tests), `docs/screenshot.png`, leftover TODO wording removed. Monitoring screenshot and log lines still to add in `docs/monitoring/` after a deployed demo run.
- 2026-12-01: F1 on `feat/umpire`: every hint teaches one UMPIRE step (Understand, Match, Plan, Implement, Review, Evaluate). Contract: response gains `stage` (backend validates, retries, fallback = `understand`). Panel shows a "Step N of 6" chip per card and a U-M-P-I-R-E strip; memory and `history_summary` carry the stage ("L1 match: …"). Needs Vishal's OK as a contract change.
- 2026-12-01: F2 on `feat/teach-me-prompt`: "Copy prompt for my AI" button (`extension/src/shared/teachPrompt.ts`): builds a Socratic UMPIRE tutoring prompt (under 4,000 chars) from the problem, the student's code, latest test run, attempt trail and hints seen, for pasting into any AI. Extension only, no backend call; disabled while a cold re-solve is due; read-only textarea fallback if the clipboard fails. Added `clipboardWrite` permission.
- 2026-12-03: Live Dojo test run. Verified `/dojo/workout/java` URL and Monaco `java` id. Fixed `fix/compiler-message`: Dojo shows Java/C++ compile errors in a separate "Compiler Message" box, now parsed and sent as `error_text` (was glued onto `expected_output`).
- 2026-12-03: `feat/subtle-coaching` (agreed with Rahul): UMPIRE stays internal (backend still sets `stage`, but replies and the "Copy prompt for my AI" text never name the framework or its steps); level 3 leaves the final decision to the student; new "knows the logic, not the language" help (stage `implement`: names the construct and explains it in words, never writes the line).
- 2026-12-03: `feat/thread-persist-hide-umpire`: the coach conversation (entries, current level, unsent draft) is saved per challenge in `chrome.storage.local` (`dc:thread:<id>`, `extension/src/shared/thread.ts`, newest 40 entries) and restored after switching tabs or sites or closing the panel; "Get a hint" now continues the conversation instead of clearing it. Panel no longer shows the U-M-P-I-R-E strip or the "Step N of 6" chip (stage is still stored and sent).
- 2026-12-03: `feat/panel-polish-logo`: new "speech-bubble D" logo (indigo→violet gradient, gold spark, transparent background; `extension/public/icons/`, PNGs 16/32/48/128 in the manifest and toolbar). Side panel decluttered: logo in header, attempt trail beside the test chip, 2-column action buttons with bigger hit targets, Copy-prompt as a quiet ghost button (disclaimer in its tooltip), one-line empty state, cold re-solve "due" as a one-line banner, Next hint beside Send, Failing case shows Dojo's compiler message.
- 2026-12-03: `feat/kalvium-logo-no-accents`: logo recoloured to Kalvium red `#EF3837` (read from Kalvium's own logo) with Dojo gold `#F0B847` spark, flat, transparent; Kalvium's "K" mark is not copied. Removed the coloured left-border accents on coach cards and cold re-solve cards/banner.
- 2026-12-03: `chore/remove-developer-section`: removed the panel's Developer section (debug dump, code/ID view, demo-mode toggle), the `DOJO_DEBUG_DUMP` message and `VITE_SHOW_DEBUG`. Demo mode is now set only at build time by `VITE_DEMO_MODE=true` (no stored `dc:demoMode` override).
- 2026-12-03: `feat/next-step-ux` (Rahul): Kalvium-themed, decluttered panel. Light only; Kalvium red `#EF3837` for the one main action and the "Your next step" box, Dojo gold for the 3-step hint bar. One contextual main button ("Why did it fail?" after a fresh failing run, else "Get a hint"); a deeper hint is "Still stuck? Show a bigger hint" inside the latest card (same failure goes one level deeper instead of repeating level 1). Only the latest exchange is shown; older hints fold behind one "N earlier hints" toggle. "Problem details" removed; the failing test or compiler error shows only after a failing run and hides once the code changes. Editing after a run shows "run the tests again" instead of diagnosing old code (`extension/src/shared/nextStep.ts`). "Observed" pill removed; a debug guess is still flagged "best guess" (hard rule 2). Backend prompt: syntax/compile errors get a plain line-and-fix answer, no punctuation quiz.
- 2026-12-03: Submission extended to 4 Dec 10 AM IST (feature freeze 4 Dec 6 AM); no deployment needed, local demo + Meet pitch. Approved the v2 overlay redesign (`docs/REDESIGN.md`, mockup linked there): auto icon on the editor, full-page scan, frosted ink panel with Kalvium red and Dojo gold, terminal-style thinking log, "I'll fix it myself" pill with auto-reopen, win screen, copy-prompt kept as small footer text. Test plan in `docs/TESTING.md`. Pitch line: Dojo Coach is Dojo's support wheels.
- 2026-12-03: V1 (v2 redesign) on `feat/v2-V1-ink-theme`: ink theme (tokens from docs/REDESIGN.md), bundled @fontsource Space Grotesk/Inter/JetBrains Mono, `html[data-mode]` from `?mode=overlay`, reduced-motion block. No behaviour change.
- 2026-12-03: V2 (v2 redesign) on `feat/v2-V2-panel-layout`: panel layout and copy (header with minimise/close in overlay mode, hairline, intro label/heading from `introCopy`, 'Your move' box, 'I'll fix it myself' + 'Bigger hint', footer with 'Copy prompt for another AI'). Logic unchanged.
- 2026-12-03: V3 (v2 redesign) on `feat/v2-V3-thinking-log`: terminal-style thinking log from real facts only (`shared/thinking.ts`, `ThinkingLog.tsx`) replaces the spinner; typewriter for the newest reply (`useTypewriter.ts`), instant for restored threads and reduced motion.
- 2026-12-03: V4 (v2 redesign) on `feat/v2-V4-pill-win`: 'Your turn' pill view (overlay; compact banner in the side panel), auto-reopen when the failure signature changes, win screen (`WinCard.tsx`, `shared/skill.ts`: skillFor, showWin). Copy-prompt footer extracted to `TeachFooter.tsx` and shown on the win screen too. Comparison card still wins after a settled cold re-solve.
- 2026-12-03: V5 (v2 redesign) on `feat/v2-V5-overlay-host`: in-page overlay host (`content/overlay.ts`: closed shadow root, blur backing + extension iframe, grow/shrink/pill animations, LAYOUT validator, tear-down on SPA leave or dead extension), toolbar click toggles it (side panel stays as fallback), `web_accessible_resources`, MutationObserver ignores the overlay. Added `WHO_AM_I` (background answers the iframe's tab id) so a background tab's overlay keeps its own challenge, and a host→iframe `VIEW` message (no student data) to keep the app's view in step. Unverified on live Dojo: Dojo's CSP could block the extension iframe.
- 2026-12-03: V6 (v2 redesign) on `feat/v2-V6-auto-icon`: auto icon (`overlay.ts`) appears once `.monaco-editor` exists on a workout page, glued to the editor's top-right with ResizeObserver + rAF-throttled scroll/resize, 'Stuck?' tag, steps 48 px down when a Dojo control is under it, real focusable button; the panel iframe is now built lazily on first open.
- 2026-12-03: V7 (v2 redesign) on `feat/v2-V7-scan`: sweep animation (`content/scan.ts`: grid, band, corner brackets on problem/editor/tests, scan log of real values, ≤1.4 s, skipped under reduced motion), first open per challenge only. Region finders live in `isolated.ts` and are handed to the overlay through `initOverlay(scanInfo)` (avoids an import cycle). Smoke-tested in headless Chromium on a mock workout page (icon, sweep, iframe panel render); live Dojo still to check by hand.
- 2026-12-03: V8 (v2 redesign) on `feat/v2-V8-instant-answer`: when a fresh failing run lands and the overlay isn't closed, the level-1 `/diagnose` is requested quietly once per failure signature (`shared/prefetch.ts`, in memory only) and shown after a ≥600 ms thinking log when the student clicks 'Why did it fail?'. Never while a cold re-solve locks the coach. No contract or backend change.
- 2026-12-03: V9 (v2 redesign) on `feat/v2-V9-tests-readme`: tests for overlay geometry and the LAYOUT validator (extension suite now 93), README 'How it works' rewritten for the overlay flow, toolbar toggle, side-panel fallback, support-wheels line, local backend is enough. `docs/screenshot.png` NOT replaced: it needs a capture of the overlay on live Dojo.
- 2026-12-03: `fix/v2-polish` (review of PR #5, rendered against a mock workout page with the real extension loaded): panel ink now near-opaque (Dojo buttons showed through); the frame hugs its content (the app reports its height in the LAYOUT message, validated 40–4000 px) instead of a fixed 780 px box; overlay header is just mark, name, score chip, minimise, close (no attempt trail, no challenge line); newest reply sits flat on the panel at 16 px with a halo on "YOUR MOVE"; compiler-error fold and main button hide once a request starts; reply box is one rounded field; win screen is open, 64 px score; scan: dimmed page, brighter band, gold label chips (red for TESTS), corners that snap in, solid ink `$ coach scan` log.
- 2026-12-03: `fix/stale-content-script`: after an extension reload, the old content script in an open tab threw "Extension context invalidated" and kept removing `#dojo-coach-root`, deleting the new copy's overlay. A left-behind copy now removes only its own host and stops its listeners and timer (`content/overlay.ts`, `overlay.test.ts`). A tab still running the old build needs one page reload.
- 2026-12-03: `feat/try-first-gate` (Vishal): coaching starts only after the student runs their own code (changed from the starter, ignoring comments and spacing; `shared/attempt.ts`, saved as `dc:attempt:<id>:<language>`). Before that: quiet icon, "Give it a try first" panel, no requests. A failed run then shows a "Stuck? I can help." popup. Reply box text 16 px, two lines. Run detection uses Dojo's "0/0" banner or a changed score; not yet verified on live Dojo. Changes the v2 design: tell Rahul.
- 2026-12-03: `fix/try-first-scan-version-checks` (Vishal): try-first could unlock on boilerplate (empty editor taken as starter, unlock saved forever). Now the starter is taken only once the editor holds non-empty code unchanged for 1.5 s; the coach opens only while the code differs from the starter (reset = locked again); new key `dc:try2:<id>:<language>` drops old state. Dojo's "didn't pass all the required checks" (banned function at 15/15) is read as `testResult.checksFailed`: not solved, no win screen, "Why did it fail?" offered, the message goes in `error_text`. Bigger, brighter 2.3 s scan; icon bounces when it unlocks. Build label (`v0.2.0 · <build time>`) in `chrome://extensions` (`version_name`) only.
- 2026-12-03: `fix/hint-latency` (Vishal, in Rahul's folder): reasoning effort `low` by default (`OPENAI_REASONING_EFFORT`, empty = provider default) and a prompt rule never to quote the student's code, which was causing guard retries. 15 benchmark requests: median 4.8 s -> 3.3 s, max 9.5 -> 7.5 s, model calls per request 1.3 -> 1.0. Guard unchanged; 75 backend tests. Tell Rahul.
- 2026-12-03: Demo polish on the same branch (`fix/try-first-scan-version-checks`, PR #9, which now also contains PR #8). Backend prompt (Rahul's folder): a misconception in the student's reply gets a level-1-depth question with a small example from the problem, whatever the level; asking for code never earns a bigger hint; a right idea is answered with "write that part and run the tests"; failed required checks = `constraint_violation`, name the banned call. Same rules in the copy-prompt text. Overlay: sticky header, expand button (720 px wide, full height; `wide` in the LAYOUT message), panel floats 32 px from the edge with gold corner marks that pop in. Thinking log shows a live status line and clock while waiting (no added delay). Win: count-up score, spark burst, "Solved on your own" badge, time to solve; first solve saved as `dc:solved:<id>` (local only, no points or streaks). Scan 1.7 s. Version 0.3.0.
- 2026-12-03: Prompt (Rahul's folder): the guiding question goes only in `question`, never in `message` (the panel showed it twice); "knows the logic, not the language" level 2 explains the one construct asked about, not the student's whole function. Re-tested on 12 cases (greedy, linked list, DP, sliding window, graph; all 4 languages): no code, 0 questions inside messages.
- 2026-12-03: `feat/start-over`: "Start this problem over" link at the bottom of the panel (inline confirm, no browser dialog) removes that problem's saved data (`dc:challenge`, `dc:thread`, `dc:solved`, `dc:resolve`, `dc:try2` for all 4 languages; `shared/startOver.ts`). The content script drops its in-memory try-first state too, so the problem is locked again until the student edits and runs. Dojo's editor code is untouched.
- 2026-12-03: `fix/overlay-clipboard`: "Copy prompt for another AI" in the overlay hit Chrome's "Clipboard API has been blocked because of a permissions policy" (the panel is an iframe on Dojo's page). The iframe now has `allow="clipboard-write"`, the panel checks the policy before using the API, and falls back to the copy command, then to the select-and-copy box.
