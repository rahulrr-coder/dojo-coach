# Dojo Coach v3: build plan

Decided by Rahul on 3 Dec 2026 (night). Submission **4 Dec 2026, 1 PM IST**, feature freeze **11 AM IST**.

Read `CLAUDE.md` first. Every hard rule there applies, especially:
1 (never show code), 3 (code and conversations stay local), 5 (never click anything on the host page) and 7 (practice pages only).

## What v3 adds, in one paragraph

Today the coach jumps from a vague nudge (level 1) straight to naming the best technique (level 2). v3 makes the student **think in order**: understand the problem, find a brute force, see what it wastes, find the better idea, plan, then build. It adapts its language to a **skill level** the student picks. It works on **Dojo, LeetCode and HackerRank**, wearing a **skin** for each site, and has a **profile** with sign in / sign out and problems solved per platform (local stub tonight, Supabase on 4 Dec).

## How the agent works (one agent, tasks in order)

1. Read `CLAUDE.md`, this file and `docs/REDESIGN.md` (the overlay you are extending).
2. Baseline first: `cd backend && pip install -r requirements.txt && pytest` and `cd extension && npm ci && npm test && npm run build`. Write the counts down; they must not go down.
3. Work on **one branch, `feat/v3`**, from the latest `main`. Do the tasks **in the order below**, one at a time. Each task ends with **one commit** (`v3 S<n>: <summary>`), then `git push`. After S1, open a **draft** pull request `feat/v3 → main` titled "v3: thinking ladder, skill levels, LeetCode + HackerRank, profile" and add a checklist of S1–S8 to its description; tick each task as it lands. Never merge it yourself.
4. Before every commit, all of these must pass:
   - `cd backend && pytest`
   - `cd extension && npm test && npm run build` (the build runs `tsc --noEmit`)
5. Self-check at the end of every task: re-read the task's **Done when** list and check each item against the code. Then re-read hard rules 1, 3, 5 and 7 and confirm the task can't break them. Write what you checked in the commit body.
6. Add one dated line per task to the session log in `CLAUDE.md`, in the same commit.
7. **Selectors you can't verify** (LeetCode, HackerRank): you have no logged-in browser on those sites. Write the adapters from the candidates below, keep every selector in one table at the top of the adapter file, make every read fail soft (return empty, never throw), and say plainly in the commit and the PR which selectors are unverified. Rahul verifies them in the morning with the probe from S8.
8. If something here is unclear or impossible, do the simplest version that keeps the hard rules, write the decision in the PR description under "Decisions to review", and keep going. Stop and ask only if a hard rule would break.
9. Time budget: if you are behind, cut in this order: S7 HackerRank adapter (keep its skin), then the profile's solved counts, then the per-skin scan variants (keep one sweep, recoloured).

## Task order

| # | Task | Folder | Rough size |
|---|---|---|---|
| S1 | Contract + backend: phases, skill level, site | `backend/` | M |
| S2 | Thinking-ladder UI | `extension/src/sidepanel`, `shared` | L |
| S3 | Skill level, profile, auth stub | `extension/src/sidepanel`, `shared` | M |
| S4 | Site-adapter layer (Dojo moved behind it, no behaviour change) | `extension/src/content`, `shared`, manifest, background | L |
| S5 | Skins + demo skin switcher | panel CSS, `overlay.ts`, `scan.ts` | M |
| S6 | LeetCode adapter | `extension/src/content/sites/leetcode.ts` | M |
| S7 | HackerRank adapter | `extension/src/content/sites/hackerrank.ts` | M |
| S8 | Probe, docs, tests, morning checklist | docs, README, tests | S |

---

## S1. Contract and backend: phases, skill level, site

**Files:** `backend/app/schemas.py`, `prompts.py`, `coach.py`, `guard.py`, `main.py` (only if needed), `backend/tests/*`.

### Contract (already written in `CLAUDE.md`)
Request gains optional `site` (`dojo | leetcode | hackerrank`, default `dojo`), `phase` (`understand | brute_force | optimise | plan | build`, default `understand`), `skill_level` (`beginner | intermediate | advanced`, default `intermediate`). Response gains `phase` (always the requested one: overwrite whatever the model says, like `level` today) and `phase_done` (bool, default `false`; forced `false` in debug mode).

### Prompt changes
Keep every existing rule. Start mode no longer uses "1 nudge / 2 approach / 3 reasoning breakdown" over the whole solution: it uses **phases**, and the level is depth **inside** the requested phase. Replace the "In start mode, use these levels" block with a phase block like this (tighten the wording, keep the meaning):

- **understand**: what goes in, what comes out, the constraints (sizes, banned operations), one example worked by hand. L1 points at one thing to notice; L2 asks them to walk a small example; L3 walks part of the example and leaves the rest. Done when the student restates the task in their own words and gets one example right.
- **brute_force**: the simplest correct idea, however slow. Never mention or hint at anything faster, never name a technique beyond plain loops and checks. L1 "what's the most obvious way, even if slow?"; L2 suggests "try every …" in words specific to this problem; L3 walks the brute force partly, leaves the last decision. Done when the student describes a correct brute force in words. Celebrate it in one short sentence ("That works. A correct slow answer is a real answer.").
- **optimise**: L1 ask what the brute force repeats or wastes and how many steps it takes at the biggest input in the constraints (for example n = 10⁵ means about 10¹⁰ steps); still no technique names. L2 name the technique and why it removes that waste. L3 reasoning up to the last decision. Done when the student states the better idea and roughly its cost. **If the brute force already fits the constraints, say so plainly and set `phase_done: true`.**
- **plan**: the steps in order, in words, plus edge cases (empty input, one element, duplicates, negatives, overflow). Done when the student lists the steps in order and names at least one edge case.
- **build**: the existing "knows the logic, not the language" help (stage `implement`): constructs in words, never a line of code. `phase_done` is not used here (always `false`); the next step is running the tests.

`phase_done` rules (put them in the prompt): set it `true` only when the student's reply (or, with no reply, their current code) clearly shows the requested phase in their own words or work. A wrong or half-right reply is `false`. Asking for the answer is `false`. When `true`, the message confirms what they got right in one sentence and the question opens the next phase gently.

Skill-level notes, appended to the user prompt (one block per level):
- **beginner**: short sentences, define any term the first time ("time complexity: how the number of steps grows with the input"), use a tiny concrete example from the problem in every reply, one small step at a time, offer help with the language as soon as the code shows they are stuck on syntax.
- **intermediate**: today's behaviour.
- **advanced**: at most 2 short sentences in `message`, no definitions, no language help unless asked, accept a one-line brute force and move to its cost.
Skill level never changes what is given away. A beginner still never gets code.

`stage` stays (internal UMPIRE): understand → `understand`, brute_force → `match` or `plan`, optimise → `evaluate` or `match`, plan → `plan`, build → `implement`. Validate as today.

Add `site` to the user prompt as one line ("Site: LeetCode"). For LeetCode, mention the student writes a function inside a given class/signature (no input reading); for HackerRank, input reading may or may not be part of the stub; for Dojo, unchanged.

### Guard
Today `find_level_leak` blocks technique names at level 1 only. In v3 apply it when **phase is `understand` or `brute_force` (any level)** or **phase is `optimise` at level 1**. Debug mode keeps today's rule (level 1 only). One retry with a note naming the phase, then the existing fallback (the fallback also returns `phase` = requested and `phase_done: false`).

### Tests (add, don't weaken any)
Defaults when the new fields are missing (old request still works); bad `phase`/`skill_level`/`site` → 422; response `phase` always equals the requested one; `phase_done` forced `false` in debug; leak guard fires in `brute_force` at level 3 and does not fire in `plan`; the prompt contains the phase block, the skill note and the site line.

**Done when:** `pytest` passes with more tests than before; an old-format request returns a valid response with `phase: "understand"`, `phase_done: false`.

---

## S2. Thinking-ladder UI

**Files:** new `extension/src/shared/ladder.ts` (+ test), `extension/src/shared/thread.ts`, `nextStep.ts`, `memory.ts` (history summary line), `extension/src/sidepanel/api.ts`, `Coach.tsx`, `styles.css`, tests.

### Logic (pure, tested)
`ladder.ts`:
```
PHASES = ['understand', 'brute_force', 'optimise', 'plan', 'build']
PHASE_LABELS = { understand: 'Understand', brute_force: 'Brute force', optimise: 'Optimise', plan: 'Plan', build: 'Build' }
nextPhase(p) -> next or null
```
`Thread` (start mode) gains `phase` and `done: Phase[]` (phases completed). Old saved threads without `phase` read as `understand` with nothing done.
`nextFor` in start mode: "Get a hint" continues the current phase; "Bigger hint" = same phase, level + 1 (max 3, then the button hides and the panel says "Tell me what you think, and I'll check it."). A phase **only advances when a reply comes back with `phase_done: true`**: then push the phase to `done`, move to the next phase at level 1. Debug mode is untouched.
`api.ts`: `buildRequest` sends `site`, `phase` (start mode; send the thread's phase in debug too, the backend echoes it) and `skill_level` (from S3; until S3 lands, `intermediate`). `CoachResponse` gains `phase?` and `phase_done?`.
`memory.ts`: the history line for a hint includes the phase ("brute_force L2: …"), so hints don't repeat across phases.

### UI
- In start mode the 3 level dots on a card become a **5-step ladder** at the top of the coach area: five labelled segments (Understand · Brute force · Optimise · Plan · Build). Done = filled with a check, current = gold with a soft pulse, later = faint. Under it, a tiny "depth" marker for the level inside the phase (1–3 small dots). Debug cards keep today's 3 dots.
- When a phase completes: the segment fills with a 400 ms pop, and a one-line toast from the extension (fixed copy, not the model) shows for ~2.5 s:
  - understand → "You've got the problem. Now, the simplest way to solve it?"
  - brute_force → "Brute force ✓ A correct slow answer is a real answer. Can we make it faster?"
  - optimise → "Faster idea ✓ Let's plan the steps."
  - plan → "Plan ✓ Your turn to build it."
- If `phase_done` comes back `true` on a hint with **no** student reply (the code already shows the phase), advance the same way with the toast "You already have this ✓".
- Main button label follows the phase: "Help me understand", "Help with a brute force", "Help me make it faster", "Help me plan", "Help me build it". "Why did it fail?" after a fresh failing run is unchanged.
- The reply box placeholder follows the phase: "Say the problem in your own words", "Describe the slowest way that works", "What does your brute force repeat?", "List the steps", "Which part are you stuck writing?"
- Persist the ladder with the thread (`dc:thread:<id>`), so it survives tab switches. "Start this problem over" resets it.
- Win screen: add "Thinking path: Understand ✓ Brute force ✓ …" from the thread's `done` list.
- Reduced motion: no pop or pulse, just the state change.

**Done when:** tests cover `nextFor` across phases, advancing only on `phase_done`, old saved threads, and buildRequest's new fields; the panel shows the ladder in start mode and the 3 dots in debug mode; the build passes.

---

## S3. Skill level, profile and auth stub

**Files:** new `extension/src/shared/profile.ts`, `extension/src/shared/auth.ts` (+ tests), new `extension/src/sidepanel/SkillPicker.tsx`, `Profile.tsx`, `App.tsx`, `styles.css`, `solved.ts`.

### Data
`dc:profile` in `chrome.storage.local`: `{ skillLevel: 'beginner' | 'intermediate' | 'advanced' | null, displayName: string, email: string }`.

`auth.ts` is the **only** place that knows about sign-in. Interface:
```
interface Session { userId: string; email: string; displayName: string }
getSession(): Promise<Session | null>
signIn(email: string, displayName: string): Promise<Session>   // stub: stores a local session
signOut(): Promise<void>
onAuthChange(cb: (s: Session | null) => void): () => void
syncProfile(p: Profile): Promise<void>        // stub: no-op
syncSolved(records: SolvedRecord[]): Promise<void>  // stub: no-op
```
The stub keeps the session in `dc:session`. Add a comment block at the top: "Supabase drops in here: see docs/PLAN-v3.md, Morning, step 3." Do **not** add `@supabase/supabase-js` tonight.

`SolvedRecord` gains `site` (`dojo` when missing, for old records). `solvedCounts()` reads every `dc:solved:*` key and returns `{ dojo, leetcode, hackerrank }`.

### UI
- **Skill picker** on first open (when `skillLevel` is null), before anything else: heading "How comfortable are you with DSA?", three cards:
  - Beginner: "I'm new to this. Explain terms and go slow."
  - Intermediate: "I know the basics. Nudge me."
  - Advanced: "Keep it short. Challenge me."
  One click saves and continues. Never shown again unless changed in the profile.
- **Profile** button in the header (a round initial or a person glyph). Opens a profile view in the same panel (back arrow returns): display name, email, skill level (3-way segmented control, saves immediately), "Problems solved: Dojo n · LeetCode n · HackerRank n", and **Sign in** (name + email, stub) or **Sign out**. Copy under the button while it's a stub: "Saved on this device." Signing out keeps local data (it's the student's own machine).
- `buildRequest` now sends the saved `skill_level`.
- A small skill chip beside the ladder ("Beginner") that opens the profile.

**Done when:** first open shows the picker, the choice is sent as `skill_level`, the profile shows counts from real `dc:solved` records, sign in / out works with the stub, and nothing but the profile and counts would ever be passed to `syncProfile` / `syncSolved` (hard rule 3). Tests for `solvedCounts`, the stub, and profile defaults.

---

## S4. Site-adapter layer (no behaviour change on Dojo)

**Files:** new `extension/src/content/sites/types.ts`, `sites/dojo.ts`, `sites/index.ts`; `isolated.ts`, `main-world.ts`, `overlay.ts`, `scan.ts` (only how regions are found), `extension/src/shared/paths.ts`, `messages.ts`, `language.ts`, `attempt.ts` (if needed), `background.ts`, `public/manifest.json`, tests.

### Interface
```
type Site = 'dojo' | 'leetcode' | 'hackerrank'
interface SiteAdapter {
  site: Site
  isPracticePage(url: URL): boolean        // hard rule 7 lives here
  editorSelector: string                    // '.monaco-editor' for all three
  readChallenge(): Challenge | null         // same Challenge shape as today
  readTestResult(): TestResult | null
  readOpenedHints(challengeId: string): string[]   // [] if the site has none
  languageFromPage(): string | null         // fallback after Monaco's language id
  runState(): { running: boolean; score: string } | null   // for try-first; null = can't tell
  regions(): { problem: Element | null; code: Element | null; tests: Element | null }
}
```
`sites/index.ts`: `adapterFor(location)` by hostname (`kalvium.community`, `leetcode.com`, `www.hackerrank.com`), and `isPracticeUrl(url)` for the background.

### Moves
- Everything Dojo-specific in `isolated.ts` (the "Challenge #" label, left pane, hints region, "You have passed X/Y", required checks, compiler message, hidden case text) moves into `sites/dojo.ts` **unchanged**. `isolated.ts` keeps the generic parts: Monaco messages, debounce, MutationObserver, snapshot sending, try-first tracking, scan info.
- `DojoSnapshot` gains `site`. Keep the type name (renaming everywhere is churn); add a comment that it now means any site.
- **Challenge keys get a site prefix**: `challengeKey = '<site>:<hash>'`. Every `dc:*` key is built from it, so all storage separates by site automatically. Existing local Dojo data from before v3 is simply not found (acceptable, say so in the log).
- `isWorkoutPath` / `isWorkoutUrl` callers switch to the adapter's `isPracticePage` / `isPracticeUrl`. The Dojo rule stays exactly `/dojo/workout` and `/dojo/workout/*` (belt test untouched).
- `main-world.ts`: poll only when the URL is a practice page of any supported site (copy the small `isPracticeUrl` check, it can't import chrome APIs). If `getModels()` returns several models, pick the one whose `getValue()` is non-empty and whose language is one of ours; prefer the model attached to the visible editor if Monaco exposes `editor.getEditors()` (`getEditors()[0].getModel()`).
- Language: Monaco id → adapter's `languageFromPage()` → **`null` means unsupported**. `DojoSnapshot.language` stays a `Language`; add `languageSupported: boolean`. When false the panel shows "Dojo Coach supports Python, C++, Java and JavaScript. Switch the editor language to get coaching." and sends nothing (hard rule 6). On Dojo the old fallback to `python` stays.
- Try-first gate: uses `adapter.runState()`. When an adapter returns `null` (can't detect runs), unlock once the code differs from the starter (same comparison as today). Write this in the log.
- Cold re-solve and required checks: only when `site === 'dojo'`.
- Manifest: content scripts and `web_accessible_resources` match `https://kalvium.community/*`, `https://leetcode.com/*`, `https://www.hackerrank.com/*`; same in `host_permissions`; add `https://*.supabase.co/*` to `host_permissions` for tomorrow. Background `onInstalled` re-injection covers all three hosts.

**Done when:** every existing test passes, Dojo behaves exactly as before on a mock workout page, `adapterFor` and `isPracticeUrl` are unit-tested (including `/contest/`, `/contests/`, `/test/` and the Dojo belt test returning false), and the build passes.

---

## S5. Skins and the demo skin switcher

**Files:** new `extension/src/shared/skins.ts` (+ test), `styles.css`, `App.tsx` (header), `overlay.ts`, `scan.ts`, `WinCard.tsx`, `ThinkingLog.tsx`.

### Skins
One object per site. Colours below are starting values taken from each site's general look; tune them against the live site in the morning. **Never** copy a site's logo, wordmark or icon: every skin uses our own mark, recoloured.

| | Dojo | LeetCode | HackerRank |
|---|---|---|---|
| Name | Dojo Coach | LeetCode Coach | HackerRank Coach |
| Ink (panel) | `#0E0D13` | `#1A1A1A` | `#0E141E` |
| Accent (main button, mark) | `#EF3837` (white text) | `#FFA116` (ink text) | `#00EA64` (ink text) |
| Second (progress, "your move", brackets) | `#F0B847` | `#2CBB5D` | `#39C6FF` |
| Scan | horizontal sweep (today) | **drop**: band falls top → bottom | **pulse**: rings grow out of the coach icon |
| Thinking log prompt | `$ coach` | `$ leet-coach` | `$ hr-coach` |
| Win sparks | gold + red | orange + green | green + blue |

Check contrast: text on an accent button must be at least 4.5:1 (dark text on orange and green).

### How it applies
- Panel: `html[data-site]` drives the CSS variables (`--red`, `--gold`, `--ink`, `--hairline`… keep the variable names, add a comment that `--red` means "accent"). The site comes from the snapshot, and before the first snapshot from the iframe URL (`sidepanel.html?mode=overlay&site=leetcode`, set by `overlay.ts`).
- Overlay shadow root: replace the hard-coded `#F0B847` / `#EF3837` in `overlay.ts` and `scan.ts` with CSS variables set on the host from the skin.
- Header name and the icon's `aria-label` use the skin name.
- Scan variants: `scan.ts` takes a `variant: 'sweep' | 'drop' | 'pulse'`; same length (≤ 1.7 s), same corner brackets and log, reduced motion skips all three.

### Demo switcher (only when `VITE_DEMO_MODE=true`)
A small chip in the panel header: "Skin: Dojo ▾" cycling Dojo → LeetCode → HackerRank → Auto. It stores `dc:skinOverride` in `chrome.storage.local`; the panel and `overlay.ts` (already listening to `storage.onChanged`) reskin **live**, including the icon and the next scan. "Auto" removes the override. The override changes only looks: the adapter, the site sent to the backend and the storage keys still follow the real page.

**Done when:** switching the chip on a mock Dojo page reskins the panel and the overlay icon instantly and the next open plays that skin's scan; tests for `skinFor(site, override)`; no site logos anywhere in `public/icons/` or the CSS.

---

## S6. LeetCode adapter

**File:** `extension/src/content/sites/leetcode.ts` (+ a parse test on a saved HTML fixture you write by hand from the candidates).

- Practice pages: `leetcode.com/problems/<slug>/` and its sub-tabs (`description`, `editorial`, `solutions`, `submissions`). Anything under `/contest/` → not a practice page.
- **Challenge id**: the `<slug>` from the URL (stable, unlike a text hash). Title: the problem title element, else `document.title` minus " - LeetCode".
- **Candidate selectors (unverified)**: description `[data-track-load="description_content"]`; title link `a[href^="/problems/"]` inside the description header or `div.text-title-large`; examples are the `<pre>` blocks or "Example N:" sections inside the description; constraints are the list after "Constraints:". Hints: LeetCode shows "Hint N" sections behind clickable toggles; read only hint text already expanded, never click.
- **Test result candidates (unverified)**: the result panel `[data-e2e-locator="console-result"]` (text like "Accepted", "Wrong Answer", "Runtime Error", "Compile Error", "Time Limit Exceeded"); case tabs "Case 1", "Case 2"; "Input", "Output", "Expected" blocks; after Submit, text like "N / M testcases passed". Map: Accepted with all cases → passed = total; Wrong Answer → visible input/expected/output from the shown case; Runtime/Compile Error → `error_text`. If counts can't be found, use passed = 0, total = 1 for a failing run and 1/1 for Accepted.
- Language: Monaco id; else the language picker button's text (`C++`, `Java`, `Python3`, `JavaScript`); anything else → unsupported.
- runState: "Pending" / "Judging" visible → running; else score from the result.
- Regions for the scan: description container, `.monaco-editor`, result panel.

**Done when:** the adapter returns a full snapshot on the hand-written fixture, every selector is in one table at the top, every read is wrapped so a missing element returns empty, and `/contest/` pages stay idle.

---

## S7. HackerRank adapter

**File:** `extension/src/content/sites/hackerrank.ts` (+ fixture test).

- Practice pages: `www.hackerrank.com/challenges/<slug>/problem` only. Not `/contests/`, not `/test/`, not anything under `/x/` or with "assessment" in the path → idle.
- Challenge id: the `<slug>`.
- **Candidate selectors (unverified)**: statement `.challenge-body-html` or `.problem-statement`; sections by headings "Input Format", "Constraints", "Output Format", "Sample Input", "Sample Output" (reuse Dojo's `splitSections` where it fits).
- **Test result candidates (unverified)**: after "Run Code", text like "Compilation error", "Wrong Answer", "Runtime Error", "Congratulations! You have passed the sample test cases"; case tabs "Test case 0"; blocks "Input (stdin)", "Your Output (stdout)", "Expected Output", "Compiler Message". After Submit, a per-test list; count passed/total if visible, else 0/1 or 1/1 as for LeetCode.
- Language: Monaco id; else the language dropdown's text; HackerRank names like "Python 3", "C++14", "C++20", "Java 8", "Java 15", "JavaScript (Node.js)" all normalise (extend `language.ts` aliases; strip version numbers).
- Regions: statement, `.monaco-editor`, result area.

**Done when:** same as S6.

---

## S8. Probe, docs, tests and the morning checklist

**Files:** `extension/src/content/probe.ts` (or inside `isolated.ts`), `README.md`, `docs/TESTING.md`, `docs/PLAN-v3.md` (this file: fill in "What was verified"), `CLAUDE.md` (page notes).

- **Probe** (demo builds only): `isolated.ts` listens for a `window.postMessage({source:'dojo-coach-probe'})` from the page console and logs a table: site, practice page?, challenge title, statement length, examples found?, code lines, language (raw and normalised), test result, regions found. Document the one-liner in `docs/TESTING.md`: `window.postMessage({source:'dojo-coach-probe'}, '*')`.
- README: v3 features, the three sites, skill levels, the ladder, privacy (what may go to Supabase and what never leaves), demo mode and the skin switcher.
- `docs/TESTING.md`: a v3 section with the manual test for each site (below).
- PR description: list every unverified selector and every "Decision to review".

---

## Morning (4 Dec, humans)

1. **Review and merge** `feat/v3` (read the "Decisions to review" list first). `npm run build`, load `extension/dist` unpacked, start the backend.
2. **Verify the adapters** on one easy problem per site (LeetCode "Two Sum", HackerRank "Simple Array Sum", any Dojo workout): open the page, run the probe, fix anything empty in the adapter's selector table, rebuild, repeat. Then run once with a wrong answer and once with a compile error, and probe again.
3. **Supabase** (Rahul, ~45 min): **DONE 4 Dec on `feat/v3-supabase`** (project in Mumbai, email + password sign-in with email confirmation off, `solved` also has `language`, `max_level`, `unaided`, `runs`, `time_to_solve_ms`; see the README privacy section). Original notes:
   - New project. SQL:
     ```sql
     create table profiles (
       id uuid primary key references auth.users on delete cascade,
       display_name text, skill_level text, updated_at timestamptz default now()
     );
     create table solved (
       user_id uuid references auth.users on delete cascade,
       site text not null, problem_id text not null, title text,
       solved_at timestamptz, hints_used int, primary key (user_id, site, problem_id)
     );
     alter table profiles enable row level security;
     alter table solved enable row level security;
     create policy "own profile" on profiles for all using (auth.uid() = id) with check (auth.uid() = id);
     create policy "own solved" on solved for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
     ```
   - `npm i @supabase/supabase-js`; `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `extension/.env` (anon key only, never the service key).
   - Swap the stub in `auth.ts`: `createClient(url, key, { auth: { storage: <chrome.storage.local adapter>, persistSession: true, detectSessionInUrl: false } })`. Sign in with **email + 6-digit code** (`signInWithOtp({ email })` then `verifyOtp({ email, token, type: 'email' })`), which needs no redirect page; or email + password if the email template is a hassle. `syncProfile` upserts `profiles`; `syncSolved` upserts `solved` (problem id, title, site, solved time, hints used only: never code or replies).
4. **End-to-end test** on all three sites: picker → ladder (reply to reach brute force ✓) → bigger hint stays in phase → wrong answer → "Why did it fail?" → fix → win screen with thinking path → profile count goes up → sign out / in → count still there from Supabase.
5. **Demo video** before 11 AM; freeze; README screenshot.

## Demo script (2 minutes)

1. Dojo workout: icon → scan → skill picker (Beginner) → "Help me understand" → reply → ladder ticks to Brute force with the toast.
2. Describe a nested-loop brute force → "Brute force ✓" → "Help me make it faster": the coach asks what it repeats and how many steps for the biggest input. No code anywhere.
3. Open the same idea on LeetCode: the coach is now LeetCode Coach (orange, drop scan). Then HackerRank (green, pulse).
4. Profile: solved per platform, sign out / in.
5. Close on the pitch line: support wheels that come off.

## What was verified (filled in by the agent that built v3, 4 Dec)

**Automated:** backend pytest 81 → 129; extension vitest 119 → 240; `npm run build` clean (normal and `VITE_DEMO_MODE=true`).

**Chromium with the real built extension, on hand-made mock pages** (proves the wiring only; none of this touched the live sites):
- Dojo page: snapshot identical to before v3 except the new `site`, `languageSupported` and `dojo:` key prefix; skins and the skin override re-colour the icon, panel and scan live; ladder, skill picker, profile and the unsupported-language note work in the panel.
- LeetCode and HackerRank mock pages: the content script finds the page, the snapshot carries the site-prefixed key, title, statement sections, test result and language, an unsupported editor language is flagged, and the LeetCode drop scan and HackerRank pulse scan draw.
- `/contest/*` (LeetCode), `/contests/*` and `/test/*` (HackerRank): no snapshot, no overlay host, no probe output.

**NOT verified (needs the live sites, morning step 2):** every selector in `LEETCODE_SELECTORS` and `HACKERRANK_SELECTORS`, how each site words its verdicts, whether LeetCode's and HackerRank's Monaco exposes `window.monaco` and `getEditors()` the way the MAIN-world script assumes, the language picker text, the hint toggles on LeetCode, and whether either site's CSP blocks the overlay iframe. The Supabase swap (step 3) is done on `feat/v3-supabase`.
