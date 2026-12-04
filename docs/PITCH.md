# SolveX pitch: run sheet (4:45–5:00 PM, 15 min)

Deck: https://claude.ai/artifact/YNaLchvpH8bcmz38wjPw8D (Rahul's lines are in each slide's speaker notes, with times).

| Time | Who | What | Marks it earns |
|---|---|---|---|
| 0:00–4:00 | Rahul | Slides 1–7: cover → DSA divide (same degree, same college) → the Dojo belt is the real gatekeeper (with the ex-Microsoft line) → what we heard (50+ students, 5+ campuses) → mentors and the two kinds of stuck → the coach → live today | Problem statement 15, Problem–solution fit 20, Innovation 10, Presentation 5 |
| 4:00–9:00 | Vishal | Live demo (below) | Functionality 20, Technical 20, UI/UX 5, Deployment 5 |
| 9:00–10:10 | Rahul | Slides 8–9: free for Kalvium + plans → roadmap and the ask | Innovation, Presentation |
| 10:10–15:00 | Rahul (Vishal for tech) | Q&A, close on time | |

Hard stop: if the demo runs past 9:30, Rahul goes straight to the roadmap slide and the ask.

## Before 4:45 (Vishal)
- Backend running: `cd backend && .venv/bin/uvicorn app.main:app --port 8000`; http://localhost:8000/health says ok.
- Extension reloaded in `chrome://extensions` (card shows 0.4.0). Signed in to LeetCode, HackerRank and Kalvium.
- Tabs open, each on a problem NOT opened before (so the scan plays): a Dojo workout, LeetCode Two Sum, HackerRank Compare the Triplets, https://dojo-coach.netlify.app signed in with Google.
- A wrong solution ready to paste for each site. Close Slack/notifications. Zoom browser to 110%.
- Plan B: if the backend or Wi-Fi fails, play the backup demo video.

## Vishal's demo (5 min)
1. **Dojo (1:30).** Open the workout: icon on the editor, click it, red sweep scans the problem, code and tests. "Give it a try first": help is locked. Paste the wrong code, run. Panel offers "Why did it fail?": it quotes the real input, expected and actual output and asks a question. No code. Point at "0 lines of code from coach".
2. **Thinking ladder (1:00).** Get a hint → reply in your own words with one example → the bar moves Understand → Brute force with a toast. Show "Bigger hint" only opens after you reply. Show "Copy prompt for another AI".
3. **LeetCode and HackerRank (1:00).** Yellow LeetCode Coach and green HackerRank Coach, same engine, own skin and scan. On HackerRank: it can't read the editor (HackerRank blocks extensions), so it coaches from the problem and the test results. Contests are left alone.
4. **Win and web app (1:00).** Fix and pass: win screen with score, hints, time, "solved on your own". Open dojo-coach.netlify.app: the belt (gold on your own, coral with hints), by language, Squads tab with a squad code and leaderboard.
5. **Tech in one breath (0:30).** Chrome extension (React, TypeScript, Vite, Manifest V3) with one small reader per site; FastAPI backend that calls the model and runs a no-code guard in Python, C++, Java and JavaScript, and stores nothing; Supabase for Google sign-in and progress with row-level security; web app on Netlify, deployed from GitHub on every push. API keys live only on the backend, never in the extension.

## Q&A prep (short answers)
- **Can't students just ask ChatGPT?** They can, and they do. We meet them where they practise, read the real failing test, and make them think in order. The copy-prompt gives their own AI the same no-code rules.
- **Does it ever give code?** No. Every reply passes a guard that blocks code in four languages; if the model slips twice, the student gets a question instead.
- **Isn't this cheating on Dojo?** It never touches belt tests, contests or assessments, and it never writes code. It's the mentor sitting next to you.
- **What data do you store?** Code, hints and chats stay in the browser. Only name, skill level and which problems were solved, with how much help, sync to the account.
- **How do mentors use it?** Today: squads and leaderboards. Next: a mentor dashboard showing who is stuck and on what.
- **Cost of AI?** Hints are short and use low reasoning effort, about 3 seconds each. Kalvium free, others pay per use or bring their own key.
- **Why will students use it?** Help appears right when a test fails, on the sites they already use, and the leaderboard rewards solving on your own.
- **What's not done?** Chrome Web Store listing, payments, mentor dashboard. All on the roadmap slide.
