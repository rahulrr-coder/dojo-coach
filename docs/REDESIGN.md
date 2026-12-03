# Dojo Coach v2: overlay redesign build plan

Approved by Rahul on 3 Dec 2026. Clickable mockup: https://claude.ai/artifact/1cPDaRfhc1b1tPvSzzfmB8 (artboard "Full flow").
Submission: **4 Dec 2026, 10 AM IST**. Stop adding features at **4 Dec, 6 AM IST**; after that only fixes, tests, README and the demo video.

Read `CLAUDE.md` first. Every hard rule there still applies. This plan changes **only the UI and how it is opened**. It does not change the API contract, the backend, the no-code guard, attempt memory or cold re-solve logic.

## The idea in one line

Dojo Coach is Dojo's **support wheels**: it appears right inside the workout, reads the page itself, points at the spot without ever writing code, steps back so the student writes the fix, and is built to come off (the cold re-solve proves it did).

## The flow (what the student sees)

| # | State | What happens |
|---|---|---|
| 1 | **Icon** | On any `/dojo/workout/...` page, once the editor exists, a 44 px dark icon (Kalvium-red mark, gold dot) pops in at the top-right corner of the editor . No toolbar or extension menu needed. **Try it first:** until the student has run their own code, the icon is quiet and the panel only says "Give it a try first". After that, a failed run shows a "Stuck? I can help." popup with a close button, and the ring breathes. |
| 2 | **Sweep** | Click the icon. A faint gold grid fades over the page, a red→gold band sweeps left to right, and gold corner brackets lock onto the problem pane, the editor and the test result. A small see-through terminal box lists what was read (`› code Java · 11 lines`, `› tests 0/15 · compile error`, `✓ ready`). Total ≤ 1.5 s. Only the first open per challenge; later opens skip straight to 3. |
| 3 | **Panel** | A frosted ink panel grows out of the icon's corner. Thin red→gold hairline on top, Kalvium mark, test chip. One main action: "Why did it fail?" after a fresh failing run, otherwise "Get a hint". Copy is encouraging: "You write every line. I'll point you at the spot and you make the fix." |
| 4 | **Thinking** | While the backend works, a terminal-style log types real facts the extension already knows (compiler line, failing case, earlier hints) one line every ~280 ms, the top hairline runs as a progress bar, and the last line waits on the reply. Never a bare spinner. |
| 5 | **Answer** | The log collapses to "▸ thought for 1.8 s · 5 steps". The message types out (click to skip). A gold "YOUR MOVE" box holds the coach's question and glows twice. Main button: **"I'll fix it myself"**. Quiet link: "Still stuck? Bigger hint". Input placeholder: "Think out loud: what do you see?" |
| 6 | **Your turn** | "I'll fix it myself" shrinks the panel into a small pill at the editor's bottom-right: "Your turn · Fix it, then Run Tests. I'm watching." The editor is fully usable. When the next test run lands, the panel reopens by itself: the win screen if all pass, otherwise the fresh-failure state. |
| 7 | **Solved** | "15/15" in green with gold/red sparks, "You fixed it yourself.", three stats (hints used · runs · "0 lines from the coach"), "YOU GOT BETTER AT: <skill>", and the cold re-solve note. |

Footer on every panel state: "never writes your code" on the left, and on the right a small text button with a copy icon: **"Copy prompt for another AI"** (the existing teach-prompt feature, unchanged behaviour, tooltip keeps the disclaimer).

The Chrome toolbar icon toggles the same overlay. The side panel stays registered as a fallback (Chrome's side-panel menu) and renders the same app.

## Design tokens

```
Ink panel     rgba(14,13,19,.86) over a backdrop blur(22px) saturate(140%)   (solid #0E0D13 in the side panel)
Surface       rgba(255,255,255,.05)   border rgba(255,255,255,.08)
Text          #F4F2F7   muted #9C98A8   faint #6F6C7A
Kalvium red   #EF3837 (main buttons, mark)   hover #FF4D4C   soft text #FF7A79
Dojo gold     #F0B847 (progress, "YOUR MOVE", brackets, scan)
Pass green    #3DD68C
Radii         panel 22 · cards/buttons 14 · chips 8
Fonts         Space Grotesk (headings, buttons) · Inter (body) · JetBrains Mono (labels, log, chips)
              bundled with @fontsource packages (no network fonts: extension CSP)
Hairline      2px, linear-gradient(90deg, #EF3837, #F0B847 60%, transparent)
```

Motion (all disabled under `prefers-reduced-motion: reduce`, where states just fade in 150 ms):

```
icon      pop 400ms cubic-bezier(.2,.8,.2,1), then breathing ring 2s loop
sweep     grid fade 0→1→0 over 1.5s; band translateX across the viewport 1.2s cubic-bezier(.45,0,.2,1)
brackets  "lock": scale 2.2→1, opacity 0→1, 500ms, staggered 150ms per region
scan log  lines rise 8px + fade, 120ms stagger
panel     grow from top-right origin: translate(30px,-30px) scale(.55) blur(10px) → none, 550ms
thinking  one line per 280ms; hairline runs as an indeterminate bar while waiting
answer    typewriter 3 chars / 16ms; click anywhere on the card finishes it
your move gold halo pulse ×2
pill      slide in 450ms; panel reopen = grow again
win       sparks rise 1.6s loop (5 sparks), stats stagger 300ms
```

## Architecture (how the overlay works)

- `extension/src/content/overlay.ts` (new, imported by `isolated.ts`, bundled into `content-isolated.js`) owns everything drawn on the Dojo page, inside **one closed shadow root** on a host `<div id="dojo-coach-root">` appended to `document.documentElement` with `z-index: 2147483000`:
  - the icon,
  - the sweep layer,
  - the panel frame = a frosted **backing div** (`backdrop-filter`, same size and radius) + an **`<iframe src=chrome.runtime.getURL('sidepanel.html?mode=overlay')>`** with a transparent background on top of it. The backing div gives the real blur of the Dojo page; the iframe reuses the whole React app unchanged, and `chrome.*` APIs keep working inside it.
- `isolated.ts`: the MutationObserver must **ignore mutations inside `#dojo-coach-root`**, or the overlay's own animation would trigger snapshot sends in a loop. (Shadow content is invisible to `findText` and `document.body.textContent` already.)
- iframe → page: `window.parent.postMessage({ source: 'dojo-coach-panel', type: 'LAYOUT', view: 'full' | 'pill' | 'closed' }, '*')`. The content script accepts it only when `event.origin === new URL(chrome.runtime.getURL('')).origin` and `event.source === iframe.contentWindow`. Nothing else crosses this channel (no student data).
- page → iframe: unchanged. Snapshots go through `chrome.runtime.sendMessage`, which reaches the iframe like it reaches the side panel. The app still asks the active tab with `DOJO_GET_SNAPSHOT`.
- `manifest.json`: add `web_accessible_resources` for `sidepanel.html`, `sidepanel.js`, `assets/*`, `chunks/*`, `icons/*`, matched to `https://kalvium.community/*`.
- `background.ts`: `setPanelBehavior({ openPanelOnActionClick: false })` and `chrome.action.onClicked` → `chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_OVERLAY' })` on workout tabs.
- The app knows where it runs from `new URLSearchParams(location.search).get('mode') === 'overlay'` and sets `document.documentElement.dataset.mode`.

## Tasks

Do them in order, one branch each (`feat/v2-<id>-<name>`). After each: `cd extension && npm run build && npm test`, and `cd backend && pytest` if anything there changed. Commit, merge to `main` with `--no-ff`, add one line to the `CLAUDE.md` session log.

### V1. Ink theme and fonts (no behaviour change)
Files: `extension/package.json`, `extension/src/sidepanel/main.tsx`, `extension/src/sidepanel/styles.css`.
1. `npm i @fontsource/space-grotesk @fontsource/inter @fontsource/jetbrains-mono`; import the 400/500/600/700 weights used, in `main.tsx`.
2. Rewrite `styles.css` to the tokens above. Keep every class name currently used by `App.tsx`, `Coach.tsx`, `ResolveCards.tsx` (grep `className`). Overlay mode (`html[data-mode="overlay"]`): `body` background transparent, panel background is the translucent ink; side-panel mode: solid ink.
3. `main.tsx`: set `document.documentElement.dataset.mode` from the URL.
4. Add a `@media (prefers-reduced-motion: reduce)` block that turns all animations off.
Done when: build passes, the side panel shows the ink look, nothing behaves differently.

### V2. Panel layout and copy
Files: `extension/src/sidepanel/App.tsx`, `Coach.tsx`, `styles.css`.
1. Header: mark (`icons/logo.svg`), "Dojo Coach", test chip (mono), minimise button (`–`, aria-label "Minimise", sends LAYOUT pill), close button (`×`, aria-label "Close", sends LAYOUT closed). In side-panel mode hide both buttons.
2. Hairline on top of the panel (class `hairline`, gets `busy` while a request is in flight).
3. Intro state copy: fresh failure → label "COMPILE ERROR · LINE N" when a compiler message has a line number, else "TESTS · p/t"; heading "So close. It didn't compile yet." (compile error) / "Not quite yet." (wrong output) / "Stuck? Let's find your next step." (no run or passing); sub "You write every line. I'll point you at the spot and you make the fix."
4. Latest coach card: label row + 3-segment gold hint bar; message; "YOUR MOVE" box with the question; then main button **"I'll fix it myself"** (→ pill) and link "Still stuck? Bigger hint" (existing `deeper` logic). Keep "N earlier hints" toggle, stale notice, locked notice, error box exactly as they work now.
5. Reply input placeholder "Think out loud: what do you see?", send button `↑` with aria-label "Send".
6. Footer: "never writes your code" + text button with copy icon "Copy prompt for another AI" (reuse `copyPrompt`, keep the tooltip text and the manual-copy textarea fallback).
Keep all logic from `feat/next-step-ux` (`nextFor`, `isStale`, `failureSignature`, thread persistence, memory recording).
Done when: every state in the mockup's steps 3 and 5 renders in the side panel with real data.

### V3. Thinking log and typewriter
Files: new `extension/src/shared/thinking.ts`, new `extension/src/sidepanel/ThinkingLog.tsx`, new `extension/src/sidepanel/useTypewriter.ts`, `Coach.tsx`.
1. `thinkingSteps(snapshot, mode, memory): string[]` (pure). Only facts the extension already has, in this order, skipping any that don't apply, at most 5:
   - compile/runtime error: `compiler  <first line of compilerMessage or error, ≤ 60 chars>`; plus `line  N` when `/:(\d+):|line (\d+)/i` finds a number
   - visible wrong output: `test  expected "<≤24 chars>" · got "<≤24 chars>"`
   - hidden failing case: `failing test is hidden · reasoning from your code`
   - start mode: `problem  <challenge label>` and `code  N lines` or `code  empty · starting from the problem`
   - `dojo hints you opened  N` when N > 0; `earlier hints  N · building on them` when memory has hints
   - always last: `plan  point at the spot, not the fix`
   Never invent reasoning the model did not do.
2. `ThinkingLog`: `$ coach think` in gold, then reveal one step every 280 ms, then a blinking caret while still waiting. When the reply arrives append `✓ checked: no code in the reply` (true: the backend guard ran), then collapse to `▸ thought for X.Xs · N steps` (click to expand). If the reply arrives before all lines are shown, show the rest at 80 ms each (no extra waiting beyond ~400 ms).
3. `useTypewriter(text)`: 3 chars per 16 ms; returns `[shown, done, finish]`; `finish()` on click; instant under reduced motion. Only the newest card types; restored threads render instantly.
4. Replace the "Thinking…" spinner in `Coach.tsx` with `ThinkingLog`.
Done when: a slow backend (add `time.sleep(3)` locally to test, do not commit) shows the log filling the wait; unit tests for `thinkingSteps` pass.

### V4. Your-turn pill, auto-reopen, win screen
Files: new `extension/src/shared/skill.ts`, new `extension/src/sidepanel/WinCard.tsx`, `Coach.tsx`, `App.tsx`.
1. App state `view: 'full' | 'pill'`. Pill view renders only: mark, "Your turn", sub "Fix it, then Run Tests. I'm watching.", button "Open". Send LAYOUT on every change (overlay mode only; in side-panel mode the pill is just a compact banner at the top).
2. While in pill view, when `failureSignature(snapshot)` changes (a new run landed): switch to full. All passed → win screen; still failing → fresh-failure intro.
3. `skillFor(memory): string` (pure): from the most recent debug hint's category (`syntax` → "Reading a compiler error and finding the line", `runtime` → "Reading a runtime error", `logic` → "Tracing your logic against a test", `edge_case` → "Thinking about edge cases", `efficiency` → "Making it fast enough", `constraint_violation` → "Working within the problem's rules"), else from the latest start-mode stage (`understand` → "Understanding the problem first", `match` → "Spotting the pattern", `plan` → "Planning before coding", `implement` → "Turning a plan into code", `review` → "Debugging your own code", `evaluate` → "Checking time and space"), else "Solving it on your own".
4. `WinCard`: shown when the latest run passes all tests and this challenge has at least one hint or one earlier failing run. "15/15" (real numbers), sparks, "You fixed it yourself." (or "Solved without a single hint." when hints = 0), stats: hints used (`memory.hints.length`), runs (`memory.attempts.length`), "0 lines from the coach"; "YOU GOT BETTER AT" + `skillFor`; cold re-solve note only when a re-solve will be scheduled (`maxLevelUsed >= 2`). The existing `ComparisonCard` still wins when a cold re-solve was just settled.
Done when: fix-and-run on live Dojo goes pill → win screen without touching the panel.

### V5. Overlay host and toolbar toggle
Files: new `extension/src/content/overlay.ts`, `extension/src/content/isolated.ts`, `extension/src/background.ts`, `extension/public/manifest.json`, `extension/src/shared/messages.ts` (add `TOGGLE_OVERLAY` and the LAYOUT shape).
1. Build the shadow host, backing div and iframe as described in Architecture. Full view: `right: 24px; top: max(72px, editorRect.top); width: 400px; height: min(780px, innerHeight - top - 24px)`. Pill: `width: 360px; height: 64px`, bottom-right of the editor rect, 16 px inset, clamped to the viewport. Closed: hidden (keep the iframe alive so the conversation and timers survive).
2. Panel open/close animations live on the host (grow from the icon corner; reverse on close).
3. `Esc` while focus is in the panel → pill (send from the app); the icon gets focus back on close.
4. MutationObserver ignore rule for `#dojo-coach-root` in `isolated.ts`.
5. Toolbar toggle in `background.ts`; manifest `web_accessible_resources`.
6. Tear everything down when the path leaves `/dojo/workout` (SPA navigation) and when the extension context dies (`!chrome.runtime?.id`).
Done when: on live Dojo the toolbar icon opens and closes the overlay, the page behind is blurred, the editor and Run Tests still work, and the belt test page shows nothing.

### V6. Auto icon
File: `extension/src/content/overlay.ts`.
1. Show the icon once `.monaco-editor` exists on a workout page. Position: `top: editorRect.top + 12px; left: editorRect.right - 56px` (fixed), updated with a `ResizeObserver` on the editor plus `scroll`/`resize` listeners throttled with `requestAnimationFrame`. "Stuck?" tag to its left, fades in 1.2 s after the icon. Hide the icon while the panel is open or in pill view.
2. Must not cover Dojo's own editor controls: if an element at the icon's centre (`document.elementFromPoint`) is a button or link outside the editor text, move the icon 48 px down.
3. Real `<button>` with `aria-label="Open Dojo Coach"`, focusable, Enter/Space works.
Done when: the icon appears within 1 s of the editor loading and stays glued to the editor corner when resizing the window.

### V7. Sweep (scan) animation
Files: new `extension/src/content/scan.ts`, `overlay.ts`, `isolated.ts` (export the region finders: label pane via `findLeftPane(findLabel().el)`, editor via `.monaco-editor`, test banner via the element holding `TEST_RESULT_RE` text).
1. `runScan(regions, facts): Promise<void>` draws, inside the shadow root: grid layer, sweep band, 4 corner brackets per found region with mono labels (PROBLEM / YOUR CODE / TESTS), and the scan log box bottom-right with 3–4 lines built from the current snapshot (challenge label + section count, language + line count, test score + error kind) and `✓ ready`. Resolves after ≤ 1.5 s, then the panel grows.
2. Regions not found are skipped silently. Under reduced motion skip the scan entirely.
3. Only the first open per challenge id (in-memory `Set` in the content script); clicking the icon again later opens the panel directly.
Done when: the first click on a new challenge plays the sweep and the brackets sit on the right boxes at 1280, 1440 and 1920 px wide windows.

### V8 (stretch, only if V1–V7 are merged). Instant first answer
Files: `Coach.tsx`, small cache module.
When a fresh failing run lands and the panel is open or in pill view, request level-1 `/diagnose` in the background once per failure signature and keep the reply. "Why did it fail?" then shows a short thinking log (≥ 600 ms) and the cached answer. Never prefetch while a cold re-solve is due (coaching is locked).

### V9. Tests, README, screenshot
1. Unit tests (vitest): `thinkingSteps` (compile error with line, wrong output, hidden case, start mode with empty code, caps at 5), `skillFor` (each category, stage fallback, default), win visibility rule, overlay geometry helpers (pill/full rect clamped to a 1280×720 viewport), LAYOUT message validator (wrong origin, wrong source, wrong shape rejected).
2. README: new "How it works" flow, the overlay, the toolbar toggle, the side-panel fallback, the support-wheels pitch line, and that a local backend is enough for SolveX (no deploy).
3. Replace `docs/screenshot.png` with the overlay on live Dojo.

## Hard rules check for this redesign
- No code to the student: unchanged backend guard; the thinking log shows only facts, never the model's text before the guard passes.
- Evidence labels: the "best guess" flag for `likely` debug replies stays.
- Data stays local: the overlay adds no network calls; the iframe is an extension page.
- No keys in the extension: unchanged.
- Unopened Dojo hints: unchanged reader.
- Belt test: nothing is drawn or read outside `/dojo/workout`.

Testing plan: `docs/TESTING.md`.
