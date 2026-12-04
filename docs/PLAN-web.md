# Dojo Coach web app: profile and progress (plan)

A small website where a student signs in with the **same account the extension uses** and sees and edits their profile and progress. It is a read-mostly window onto the two Supabase tables the extension already fills. No new backend, no new tables, no code or conversations in the cloud.

Start this **after the SolveX submission (4 Dec 2026, 1 PM IST)**. CLAUDE.md lists dashboards as out of scope; Rahul approved this one, for the student's own data only (no mentor views, leaderboards, points or streaks). Task W0 records that in CLAUDE.md.

## How an agent should work on this plan

1. Read `CLAUDE.md` first, then this file. Hard rules 3 and 4 matter most here.
2. Branch `feat/web-profile` from the latest `main`. Do the tasks W0–W7 **in order**, **one commit per task** (message starts with the task id, e.g. `W3: stats page`), push after each.
3. Work **only** inside the new `web/` folder, plus `CLAUDE.md`, `README.md` and this file. **Do not touch `extension/` or `backend/`.** If you think one of them needs a change, stop and write it in the PR description under "Needs a change elsewhere".
4. After W7, open **one pull request into `main`**. Do **not** merge it. Its description says what was built, what was checked, what was not, and how to test it in five steps.
5. When something in this plan is unclear, choose the plainest option that works and note it in the PR under "Decisions to review". Don't add features that aren't here.
6. Keep it small. A rough budget: under ~1,200 lines of TypeScript/TSX plus CSS. No UI kit, no state library, no router library, no CSS framework.

## What it does (the whole scope)

- **Sign in / Create account** with email + password (Supabase Auth, the same project and the same accounts as the extension). Readable errors.
- **Profile:** display name and skill level (Beginner / Intermediate / Advanced) with the same one-line blurbs as the extension. Saving writes the `profiles` row. The extension picks up the new skill level the next time its panel opens (it reads the account's profile on load; see `extension/src/sidepanel/App.tsx`).
- **Progress:**
  - Problems solved per site: Dojo, LeetCode, HackerRank.
  - **By language:** solved, solved on your own (no hints), hints per problem, deepest hint level used on average.
  - **Recent solves:** a list, newest first: title, site, language, when, hints used, "On your own" badge when unaided, time to solve.
  - Simple filters on the list: site and language (two `<select>`s).
- **Delete my progress:** removes the user's `solved` rows and `profiles` row (RLS allows it), behind an inline confirm. It does not delete the auth account (that needs the service key, which never goes in a browser); the page says so and tells the student to ask the team for a full account deletion.
- **Sign out.**

Not in scope (do not build): leaderboards, comparisons with other students, mentor or admin views, points, streaks, badges beyond "On your own", charts libraries, editing or adding solves by hand, email changes, password reset by email (Supabase's built-in mailer is rate-limited; note it as a follow-up), social login, any server code, any new table or column.

## Data it reads and writes (already exists in Supabase)

```
profiles(id uuid pk = auth.users.id, display_name text, skill_level text, updated_at timestamptz)
solved(user_id uuid, site text, problem_id text, title text, solved_at timestamptz,
       language text, hints_used int, max_level int, unaided boolean, runs int, time_to_solve_ms bigint,
       primary key (user_id, site, problem_id))
```

- Row-level security on both: a user can only read and write rows where the id is their own. The web app never filters by user id for safety; RLS does that. It may still add `.eq('id', userId)` on `profiles` to get one row.
- `site` is `dojo | leetcode | hackerrank`. `language` is what the extension recorded, normally `python | cpp | java | javascript`; show anything else as it is.
- `problem_id` already carries the site prefix (`leetcode:two-sum`). Don't show it; show `title`.
- A new account may have **no `profiles` row** yet (the extension creates it on first sign-in). Use `.maybeSingle()` and treat `null` as "not set yet"; saving the profile upserts it.
- Email comes from the auth user (`session.user.email`), not from `profiles`.
- Display name: `profiles.display_name`, else the auth user's `user_metadata.display_name`, else the part of the email before `@`.

## Tech

- `web/`: **Vite + React 18 + TypeScript**, the same versions as `extension/package.json` (react 18.3.1, vite 5.4.x, typescript 5.6.x, vitest 2.x). `@supabase/supabase-js` v2.
- Env: `web/.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the **anon** key only, never `service_role`). `web/.env.example` with both empty. `.env` and `.env.local` in `web/.gitignore`. Rahul copies the two values from `extension/.env`.
- Supabase client: `createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })` (default localStorage is fine on a normal web page). If either env var is missing, render one screen that says "Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in web/.env" and nothing else.
- Screens without a router: one `view` state (`'signin' | 'progress' | 'profile'`), header tabs to switch. Signed out always shows sign-in.
- Look: the extension's Dojo ink theme. Copy the colour tokens from `extension/src/shared/skins.ts` (Dojo skin: ink `#0E0D13`, accent `#EF3837`, gold `#F0B847`) and the fonts (`@fontsource/space-grotesk`, `@fontsource/inter`, `@fontsource/jetbrains-mono`) into CSS variables on `:root`. Our own mark only, no Kalvium, LeetCode or HackerRank logos (copy `extension/public/icons/icon128.png` as the favicon). Dark only is fine. Must work at 375 px wide (one column) and look tidy at 1280 px (max-width ~880 px, centred).
- Shared logic: **copy** what is needed from the extension into `web/src/lib/` (do not import across folders, the two builds stay independent). Put a comment at the top of each copied function naming the source file. Candidates: `solvedStats` from `extension/src/shared/solved.ts` (adapt its input to the row shape), `formatDuration` from the same file, `friendlyAuthError` from `extension/src/shared/auth.ts`, `SKILL_LABELS` / `SKILL_BLURBS` from `extension/src/shared/profile.ts`, `LANGUAGE_LABELS` + `normalizeLanguage` from `extension/src/shared/language.ts`, `SITE_LABELS` from `extension/src/shared/site.ts`.
- Accessibility basics: real `<label>`s, `<button>`s, `role="alert"` on errors, visible focus outlines, a `<table>` with `<th scope>` for the language stats, enough contrast on the ink background.

## Files (target layout)

```
web/
  index.html
  package.json            scripts: dev, build ("tsc --noEmit && vite build"), test ("vitest run"), preview
  tsconfig.json
  vite.config.ts
  .env.example  .gitignore
  public/favicon.png
  src/
    main.tsx
    App.tsx               session state, view switch, header
    supabase.ts           client or null
    api.ts                every Supabase call in one file (see W2)
    lib/stats.ts          summarise rows (copied + adapted)
    lib/format.ts         dates, durations, labels (copied)
    lib/errors.ts         friendlyAuthError (copied)
    views/SignIn.tsx
    views/Progress.tsx
    views/Profile.tsx
    styles.css
    __tests__/stats.test.ts
    __tests__/errors.test.ts
    __tests__/api.test.ts
```

## Tasks

### W0. Scope note and scaffold ✅ done
- CLAUDE.md: under "Out of scope", add "except the student's own profile web app in `web/` (docs/PLAN-web.md, approved by Rahul 4 Dec)". Under "Architecture", add a `web/` line. Session-log line.
- Scaffold `web/` (by hand or `npm create vite@5 web -- --template react-ts`, then trim the template to the layout above, pin versions as in Tech). `.gitignore` (`node_modules/`, `dist/`, `.env`, `.env.local`), `.env.example`.
- `npm run build` and `npm test` pass (one trivial test is fine at this point).

### W1. Supabase client and session ✅ done
- `src/supabase.ts` as in Tech.
- `App.tsx`: `getSession()` on load, `onAuthStateChange` subscription (unsubscribe on unmount), a loading state while the first session read is pending (no flash of the sign-in screen).
- The missing-env screen.

### W2. `api.ts`: every Supabase call, one file ✅ done
Functions, each returning plain data and throwing an `Error` with a readable message (use `friendlyAuthError` for auth):
- `signIn(email, password)`, `signUp(email, password, displayName)` (display name in `options.data.display_name`; Supabase answers a sign-up for an existing email with a user that has **no identities** and no session: treat that as "That email already has an account."), `signOut()`.
- `loadProfile(userId)` → `{ displayName, skillLevel } | null`.
- `saveProfile(userId, { displayName, skillLevel })` → upsert `{ id, display_name, skill_level, updated_at: new Date().toISOString() }`. Validate first: display name trimmed, 1–60 chars; skill level one of the three or null.
- `loadSolved()` → rows mapped to camelCase: `{ site, problemId, title, solvedAt: Date, language, hintsUsed, maxLevel, unaided, runs, timeToSolveMs }`, ordered by `solved_at` desc. Null numbers become 0, null booleans false, null language ''.
- `deleteMyProgress(userId)` → delete from `solved` (RLS limits it to the user) then delete the `profiles` row.
- Tests (`__tests__/api.test.ts`): mock the client module with `vi.mock` (see `extension/src/__tests__/supabaseAuth.test.ts` for a working fake). Check: the upsert sends exactly those four profile fields; `loadSolved` maps nulls; the no-identities sign-up throws the "already has an account" message; a wrong password maps to "Wrong email or password."

### W3. Sign-in screen ✅ done
- Email, password (min 6, `autocomplete` set), display name (only shown for Create account). Two buttons: Sign in, Create account. Inline error. Disabled while busy.
- One line under the form: "Same account as the Dojo Coach extension. Only your name, skill level and solved problems are stored. Never your code."
- No "forgot password" link (see Not in scope); instead the line "Forgot it? Ask the team to reset it."

### W4. Progress page (the default view when signed in) ✅ done
- `lib/stats.ts`: `summarise(rows)` → `{ counts: { dojo, leetcode, hackerrank }, languages: [{ language, solved, unaided, hintsPerProblem, avgMaxLevel }], total, unaidedTotal }`, languages sorted by solved desc then name. Unit-test it with a hand-made list (mixed sites, languages, an unknown language, zero hints, a null language).
- Top: three site tiles with the counts (site name, number). A line "N solved, M on your own".
- "By language" table (Language, Solved, On your own, Hints per problem, Deepest hint (avg)). Labels from `LANGUAGE_LABELS`; unknown languages shown as recorded.
- "Recent solves" list with the two filters (site, language; "All" default). Each item: title, site label, language label, relative date ("3 h ago", "2 days ago", else the date), "N hints" or the "On your own" badge, time to solve via `formatDuration`. Show 20, then a "Show more" button.
- Empty state (no rows): "No solved problems yet. Solve one with the extension open and it shows up here."
- Errors loading (offline, RLS): one readable line and a Retry button, never a blank page.

### W5. Profile page ✅ done
- Display name field and the 3-way skill control with the blurbs, a Save button, "Saved" confirmation, inline errors. Prefill from `loadProfile`, else from user metadata / email.
- Email shown read-only.
- A short note: "The extension uses this skill level the next time you open its panel."
- "Delete my progress" at the bottom: inline confirm ("This removes your solved problems and profile from your account. Your code was never stored. This can't be undone." + Delete / Cancel). After deleting, reload the data. Then the note about full account deletion.
- Sign out button.

### W6. Polish and checks ✅ done
- Responsive check at 375 px and 1280 px (layout, no horizontal scroll), keyboard-only pass (tab order, focus visible, Enter submits forms).
- Loading states on each fetch; no layout jump when data arrives (reserve space).
- `npm run build` has no TypeScript errors, `npm test` passes.
- Privacy check: `grep -ri service_role web/src web/dist` finds nothing; the only network calls are to the Supabase URL (check the DevTools Network tab in `npm run preview`).

### W7. Docs and PR ✅ done
- README: a "Web app" section: what it shows, how to run (`cd web && npm install`, copy the two values from `extension/.env` into `web/.env`, `npm run dev`), that it uses the same account as the extension, what is stored (same list as the privacy section) and that nothing else is.
- This file: tick each task as done, and add "What was verified" (what you checked by running it, what you could not).
- CLAUDE.md session-log line.
- Open the PR (see "How an agent should work"). PR title: `Web app: profile and progress (W0–W7)`.

## What was verified (4 Dec 2026, `feat/web-profile`)

Checked by running it:
- `cd web && npm test` (15 tests: `api.ts` against a fake client, `summarise`, labels and dates, error messages) and `npm run build` (no TypeScript errors) pass.
- The built app in headless Chromium against a **faked** Supabase (every `*.supabase.co` request intercepted and answered by a script with 27 made-up solves): keyboard-only sign-in (Tab order, Enter submits, focus outline visible), "Wrong email or password." for a bad password, the 6-character message for a 3-character one; progress tiles, totals and the language table match the data (unknown language shown as recorded, a null language as "Unknown"); 20 recent solves, then Show more; both filters; profile prefill from user metadata, Save upserts exactly `id, display_name, skill_level, updated_at` with the name trimmed; Delete sends a `solved` delete then a `profiles` delete and the progress page then shows the empty state; Sign out returns to sign-in and the next sign-in lands on Progress; a failed load shows one readable line and a Retry button.
- 375 px: one column, `scrollWidth` = viewport width on Progress and Profile (no sideways scroll). 1280 px: centred, max 880 px.
- No request left the page except to the Supabase URL. `grep -ri service_role web/src web/dist` finds nothing.

Not checked (needs the real project keys in `web/.env`):
- Sign-in and sign-up against the real Supabase project, real RLS on `profiles` and `solved` (including that the deletes are allowed by the policies), and that the extension picks up a skill level changed on the web (acceptance steps 2–4 and 7).

## Hosting (not needed for the PR)
Local (`npm run dev`) is enough to review. Later it can go on any static host (Netlify, Vercel, Cloudflare Pages) with the same two env vars at build time. Because email confirmation is off and there's no magic link, Supabase needs no redirect URL setup. If password reset by email is added later, set the Site URL in Supabase Auth settings first.

## Acceptance checklist (the reviewer runs this)
1. `cd web && npm ci && npm test && npm run build` pass. `extension/` and `backend/` are unchanged in the diff.
2. Sign in with an account made in the extension: counts and the language table match the extension's Profile screen.
3. Create a new account on the web: sign-in works at once; the extension can sign in with it too.
4. Change the skill level on the web, reopen the extension panel: the new level shows there.
5. Filters on Recent solves work; empty state shows for a fresh account.
6. Wrong password shows "Wrong email or password."; a 3-char password shows the 6-character message.
7. Delete my progress removes the rows (check the Supabase table editor) and the page shows the empty state.
8. 375 px wide: one column, no sideways scroll.
9. No `service_role`, no code, hints or replies anywhere in `web/`.
