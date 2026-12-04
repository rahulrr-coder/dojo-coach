# Polish pass after the live test (4 Dec 2026)

Found by Rahul testing the extension on Dojo, LeetCode and HackerRank, and the web app at https://dojo-coach.netlify.app.
Fix in this order: the first three block the demo.

## Rules for the agent
- Read `CLAUDE.md` first. Hard rules 1–7 still apply (never show code, practice pages only, nothing but profile + solve records leave the browser).
- Branch `fix/polish` from latest `main`. One commit per task (`P1: …`), push after each, one PR into `main` at the end. Don't merge.
- After each extension task: `cd extension && npm test && VITE_DEMO_MODE=true npm run build`. After each web task: `cd web && npm test && npm run build`. Test counts must not drop.
- Don't touch `backend/`. No new dependencies unless a task says so.
- Panel = `extension/src/sidepanel/*` (rendered in the overlay iframe). Overlay host, icon, pill, scan = `extension/src/content/overlay.ts`, `content/scan.ts`. Site adapters = `extension/src/content/sites/*.ts`. Try-first = `extension/src/shared/attempt.ts` + `content/isolated.ts`.

## P1. HackerRank: "Write your own code / Run tests" never ticks (blocker)
On `hackerrank.com/challenges/simple-array-sum/problem` (Python 3), editing the code and running all tests green still shows "Give it a try first" with both steps unticked. Dojo works.
- Reproduce with the demo build and the console probe (`window.postMessage({ source: 'dojo-coach-probe' }, '*')`; it prints a `console.table`). Check: code lines, language, test result, run state.
- Likely causes, check each: (a) the MAIN-world script (`content/main-world.ts`) reads the wrong Monaco model or stops posting code on HackerRank, so the code never "differs from the starter"; (b) `hackerrank.ts` `runState()` never reports a finished run (HackerRank's result box `.challenge-response` exists, empty, before any run; after Run Code the verdict text appears inside it, e.g. "Congratulations, you passed the sample test case." / "Wrong Answer" / "Compilation error"); (c) the starter snapshot is taken after the student already edited.
- Fix in the adapter / try-first code, add a test with a HackerRank result fixture (see `src/__tests__/hackerrankAdapter.test.ts`). Done = editing + Run Code ticks both steps and unlocks the coach on HackerRank, Dojo and LeetCode unchanged.

## P2. HackerRank scan animation doesn't play (blocker)
The first open on HackerRank shows no sweep. The skin uses scan variant `drop` (`shared/skins.ts`); check `content/scan.ts` plays `drop` and that the HackerRank regions (problem, code, tests) are found (probe rows `region: …`). Simplest acceptable fix: use the same `sweep` animation on every site, recoloured by the skin. Done = first click on each site plays the sweep, then the panel opens.

## P3. First-open flow: sweep, try first, quiet until asked
Wanted flow on every site:
1. First click on the icon for a problem: page sweep animation, then the panel says "Give it a try first" (already exists).
2. Student runs the tests and they fail: do **not** pop the full panel open. Show the small pill / icon state "Stuck? I can help." (pulse once). Today a new failing run auto-reopens the panel (v2 V4 "auto-reopen"); turn that off.
3. Student clicks the pill or icon: the panel opens and **stays open** until they minimise it. Never auto-minimise or auto-reopen it while they read.
Done = no automatic open/close after the first click; only the student opens and minimises it.

## P4. Panel header: remove the skin picker and the close button
- Remove the "Skin: Auto" control from the panel header everywhere, including demo builds. The skin is always picked from the site automatically (`shared/skins.ts`, `useApplySkin`). Delete the switcher component and its `dc:skinOverride` reading if nothing else uses them.
- Remove the close (×) button; keep minimise (–). Minimise already hides the panel to the pill; the toolbar icon still toggles the overlay.
- Keep the score chip and the expand button. Done = header shows mark, name, score chip, expand, minimise.

## P5. Panel colours: less flat
The panel's plain red buttons and blue accents look generic. Keep each site's skin hues but add depth: a slightly lighter ink surface for cards (`color-mix` of ink and white ~4–6%), a soft gradient on the main button (accent → a 10% lighter accent), gold reserved for "your move" and progress, a 1px inner highlight on the panel edge. No new fonts. Keep contrast ≥ 4.5:1 for text. Check on all three skins.

## P6. Web: remove "Powered by Netlify"
The badge bottom-right of https://dojo-coach.netlify.app is injected by Netlify, not our code (`grep -ri netlify web/src` should find nothing). Turn it off in Netlify: Project configuration → look for the Netlify badge / "Powered by Netlify" or the deploy toolbar setting and disable it. If it can't be disabled on the free plan, note it in the PR; do not hide it with CSS.

## P7. Web: use the width
On desktop the app pages are a narrow centred column (`.page` max 760 px).
- Header and pages share one max width of 1200 px with 32 px side padding.
- Progress at ≥ 1024 px: two columns. Left (wider): the headline count, the belt, the site row, Recent solves. Right (sticky, 360 px): By language. Below 1024 px: today's single column.
- Profile at ≥ 1024 px: form on the left, delete zone on the right.
- Landing already uses 1080 px; align it to 1200 px.

## P8. Web: less vanilla colour
Keep washi background, ink text, Kalvium red for actions, Dojo gold for "on your own". Add: a faint warm-to-cool background wash behind the landing hero and the Progress headline (radial gradient, very low opacity, no images), gold→amber gradient on the belt's "on your own" strips, the headline count in ink with the word "solved" in a muted tone (not a different colour per word). Dark mode gets the same treatment. Respect `prefers-reduced-motion`.

## Finish
- `docs/TESTING.md`: add the P1–P3 checks per site.
- `CLAUDE.md` session-log line; HackerRank page notes updated with what P1 found.
- PR titled `Polish after live test (P1–P8)` with what changed, what was checked on which site, what wasn't, and screenshots of the panel on each site and the web app at 1440 px.
