# Demo plan for Vishal (live: 5 min, 4:00–9:00 in the pitch)

Same path for the live demo and the 2-minute recorded video, so every rehearsal is practice for both.
Language everywhere: **Python 3**. Fixed problems only. No live "judge picks a problem" during the 5 minutes (see the end).

## 0. Setup that must be done before the day (on the laptop that will demo)

- [ ] `git pull` on `main`. Backend: `backend/.env` has the model key. Extension: `extension/.env` has the Supabase URL + anon key and `VITE_WEB_URL=https://dojo-coach.netlify.app`. Build: `cd extension && VITE_DEMO_MODE=true npm run build`. Load `extension/dist` unpacked; card shows **0.4.0**.
- [ ] **Google sign-in in the extension only works for an extension ID Supabase knows.** An unpacked extension's ID depends on the folder it's loaded from, so it is different on your laptop. Open `chrome://extensions`, copy the ID, and send it to Rahul to add `https://<ID>.chromiumapp.org/**` in Supabase → Authentication → URL Configuration. (Or demo from Rahul's laptop.)
- [ ] Signed in to LeetCode, HackerRank and Kalvium in the same Chrome profile.
- [ ] Rehearse the full path 2–3 times, resetting each time (section 5).

## 1. 10 minutes before (4:35)

- [ ] Start the backend: `cd backend && .venv/bin/uvicorn app.main:app --port 8000`. Open http://localhost:8000/health and check it says `"status":"ok"`.
- [ ] Reset everything (section 5). Close Slack, mail, notifications. Browser zoom 110%. One Chrome window with these tabs, in order:
  1. Dojo workout (Python), opened but panel not clicked
  2. https://leetcode.com/problems/two-sum/ (language: Python3)
  3. https://www.hackerrank.com/challenges/compare-the-triplets/problem (language: Python 3)
  4. https://dojo-coach.netlify.app signed in with Google
- [ ] Keep this file open on your phone with the code snippets below. Copy them into a note on the laptop for quick pasting.
- [ ] Plan B ready: the recorded video in a tab.

## 2. The path (live, 5 min): extension first, then the web app

### A. Dojo (1:30). Shows: try-first, the red scan, "Why did it fail?"
1. Dojo tab. "This is a normal Dojo workout. Notice the Dojo Coach icon on the editor."
2. Click the icon: the **red sweep** scans the problem, code and tests, then the panel says **"Give it a try first"**. "It won't help until I've tried."
3. Write a short, wrong first attempt inside the function (any honest mistake: wrong condition, off-by-one, or `return 0`). Click **Run**.
4. The panel unlocks. Click **"Why did it fail?"**: it quotes the real input, expected and your output, then asks one question. "No code, ever: see '0 lines of code from coach'."
> Dojo assigns workouts, so the problem can vary. In rehearsal, note which problem you get and prepare the wrong attempt for it. If the problem is hard, use **Start this problem over** and keep it short: the point is the scan and the diagnosis.

### B. LeetCode, Two Sum (1:45). Shows: yellow skin, thinking ladder, reply-before-hint, win
Link: https://leetcode.com/problems/two-sum/ (Python3)
1. Click the icon: **yellow sweep**, "LeetCode Coach". Same engine, different skin.
2. Paste the WRONG code and click **Run**:
```python
class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        for i in range(len(nums)):
            for j in range(len(nums)):
                if nums[i] + nums[j] == target:
                    return [i, j]
```
   (Case 2, `[3,2,4]`, 6, gives `[0,0]`: it uses the same element twice.)
3. **"Why did it fail?"**: it points at using one element twice, from the real case.
4. Show the ladder: **Get a hint** → type in the reply box:
   `I need two different indices whose values add to target, e.g. [2,7,11,15] with 9 gives [0,1]`
   → the bar moves **Understand → Brute force** with a toast. Point out: "Bigger hint only opens after I reply in my own words."
5. Hover **"Copy prompt for another AI"**: "Students can continue in ChatGPT with the same no-code rules."
6. Paste the RIGHT code, click **Run** → **win screen** (score, runs, time, 0 lines from coach):
```python
class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
```

### C. HackerRank, Compare the Triplets (1:00). Shows: green skin, a runtime error explained
Link: https://www.hackerrank.com/challenges/compare-the-triplets/problem (Python 3)
1. Click the icon: **green sweep**, "HackerRank Coach". "HackerRank blocks extensions from its editor, so here the coach works from the problem and the test results."
2. Replace only the function body with the WRONG code, click **Run Code**:
```python
def compareTriplets(a, b):
    alice = 0
    bob = 0
    for i in range(3):
        if a[i] > b[i]:
            alice += 1
        else:
            return -1
    return [alice, bob]
```
3. **"Why did it fail?"**: it explains the function returns a single number instead of both scores. It never points at HackerRank's own lines.
4. RIGHT code, **Run Code** → win:
```python
def compareTriplets(a, b):
    alice = sum(1 for x, y in zip(a, b) if x > y)
    bob = sum(1 for x, y in zip(a, b) if x < y)
    return [alice, bob]
```

### D. Web app (1:00). Shows: sync, belt, a cohort (squad) with an invite list
Sign in to https://dojo-coach.netlify.app with your **Kalvium Google account**. Any Kalvium Google account, mentor or student, can create a squad; anyone can join with its code.
1. Refresh: the solves just made are on the **belt** (on your own vs with hints), by site and by language.
2. **Mentors** tab: create a squad for a cohort (e.g. "Squad 100"). Show the 6-letter **invite code** with Copy. "A squad is a cohort: the mentor shares this code with the batch."
3. **Invite list**: paste two or three student emails and Save. "Now only these Google accounts can join with the code, so a leaked code doesn't let strangers in." Point at **Joined / Not joined yet**.
4. The **member table**: points, solves this week, per-site counts, last active, and the inactive 7+ days flag. "This is the visibility mentors told us they were missing. They see progress, never code or chats."
5. Optional: **Squads** tab shows the same cohort's leaderboard from a student's side. "Solving on your own scores 3, hints score less."
> Rehearsal: create the squad beforehand, add your own second Google account to its invite list and join with it, so the member table isn't empty.

### E. Tech in one breath (0:20)
Chrome extension in React + TypeScript (Manifest V3) with one small reader per site; FastAPI backend that calls the model and blocks code in Python, C++, Java and JavaScript, and stores nothing; Supabase for Google sign-in and progress with row-level security; web app on Netlify, redeployed from GitHub on every push. API keys live only on the backend. Hand back to Rahul.

## 3. If something goes wrong
- Coach slow (> 8 s): keep talking about what it reads ("it's reading the failing test"). Still nothing: say "network hiccup", move to the next site.
- Panel stuck locked: click **Start this problem over** at the bottom of the panel, run again.
- Backend down: switch to the video tab, narrate over it.
- Never debug live. Move on.

## 4. Letting the judges pick a problem?
Not in the 5-minute slot: a hard or unsupported problem can stall the demo. Offer it in Q&A only if there are 2+ minutes left: "Pick any **Easy** problem on LeetCode, in Python." Then just show the scan, the try-first lock, and one hint after a deliberately wrong first line. Don't promise to solve it.

## 5. Reset to a clean state (do this before every rehearsal and before going live)
1. On each problem (Dojo, LeetCode, HackerRank), open the panel and click **Start this problem over** → confirm. This clears that problem's local data and locks it again.
2. Reset each editor to the starter code: LeetCode's reset icon, HackerRank's "restore default code" icon, Dojo's reset.
3. Web app → Profile → **Delete my progress** (only after step 1 on every problem, otherwise the extension uploads them again). Leave any test squads (Squads → Leave).
4. Reload every tab. A reload makes the scan play again on the next click.

## 6. The 2-minute video (record after one clean rehearsal)
- Yes, talk over it. A voice-over explains *why* each step matters; music alone doesn't. Record at 1080p, mic close, Chrome full screen. Use OBS, Loom or any screen recorder.
- Same path as above, compressed:
  - 0:00 "This is Dojo Coach. It coaches you through DSA problems on Dojo, LeetCode and HackerRank without ever writing your code."
  - 0:10 LeetCode: icon → yellow scan → "try it first" → wrong code → Run → "Why did it fail?"
  - 0:45 Reply in your own words → ladder moves → right code → win screen
  - 1:10 HackerRank: green scan → runtime error explained → fix → win
  - 1:30 Web app: belt and squads leaderboard
  - 1:45 "To run it: clone the repo, start the backend, build the extension and load it unpacked. Steps are on dojo-coach.netlify.app. Thanks."
