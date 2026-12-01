# Dojo Coach

**Team Fable · Kalvium SolveX 2026**

A browser extension that coaches Kalvium students on Dojo coding problems without ever giving them the code.

## The problem

Students get stuck on Dojo problems. They don't know how to start, and failed tests don't tell them why. Dojo's built-in hints are the same for everyone, so many students paste the problem into ChatGPT and copy the solution, which teaches them nothing.

## Our solution

Dojo Coach sits next to the Dojo editor. It reads the problem, the student's code and their test results, then guides them step by step:

- **Understands the challenge:** reads the problem, constraints, examples, the student's code and the latest test result automatically. No copy-pasting into a chatbot.
- **Coaches in 3 levels:** a nudge, then the approach, then a reasoning breakdown. It never writes code, even at the last level.
- **Explains failures:** sorts each failure into syntax, runtime, logic, edge case, efficiency, constraint violation or unknown, and says what it actually saw versus what it suspects.
- **Remembers attempts:** keeps each attempt on the student's own computer so it builds on earlier hints instead of repeating them.
- **Cold re-solve:** problems a student needed real help with come back 48 hours later with the coach switched off, to show whether they learned the pattern.

## How it works

```text
Dojo page (problem, Monaco editor, test results)
        │
        ▼
Extension (content script → sidebar → local storage)
        │
        ▼
Backend (FastAPI: coaching prompts + no-code guard)
        │
        ▼
Hosted LLM
```

Student code and history stay in the browser's local storage. The backend forwards requests to the model and filters replies, and stores nothing.

## Status

Building during SolveX, 30 Nov – 3 Dec 2026. Setup and run instructions will be added as the extension and backend come together.

## Run the extension (Milestone 1: page reader, no AI yet)

Needs Node 20+ and Chrome 116+.

```bash
cd extension
npm install
npm run build      # outputs extension/dist
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension/dist` folder.
3. Open a challenge on `https://kalvium.community/dojo/...` (reload the tab if it was already open).
4. Click the Dojo Coach toolbar icon (pin it from the puzzle-piece menu). The side panel shows the challenge title, the start of the statement, your live code and the latest test result.

After changing code, run `npm run build` again, click the reload icon on the extension card, then reload the Dojo tab.

## Team

Team Fable
