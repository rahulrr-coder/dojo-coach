import { useEffect, useState } from 'react';

const REPO = 'https://github.com/rahulrr-coder/dojo-coach';

// Real coach output from a backend test on Two Sum (4 Dec 2026), not invented copy.
const DEMO_MESSAGE = 'Notice that the output is the positions of the two numbers, not the numbers themselves.';
const DEMO_QUESTION = 'In your own words, what are you given, and what exactly must you return?';
const PHASES = ['Understand', 'Brute force', 'Optimise', 'Plan', 'Build'];

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Types `text` once after `delay` ms; shows it whole when motion is reduced.
function useTypewriter(text: string, delay: number, speed = 22): string {
  const [n, setN] = useState(() => (reduced() ? text.length : 0));
  useEffect(() => {
    if (reduced()) return;
    let i = 0;
    let timer = 0;
    const start = window.setTimeout(function step() {
      i += 1;
      setN(i);
      if (i < text.length) timer = window.setTimeout(step, speed);
    }, delay);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
    };
  }, [text, delay, speed]);
  return text.slice(0, n);
}

function CoachDemo() {
  const message = useTypewriter(DEMO_MESSAGE, 900);
  const question = useTypewriter(DEMO_QUESTION, 900 + DEMO_MESSAGE.length * 22 + 300);
  return (
    <figure className="demo" aria-label="Example: the coach on LeetCode's Two Sum asks a question instead of giving code">
      <div className="demo-head">
        <img src="/favicon.png" alt="" width={22} height={22} />
        <span className="demo-title">Two Sum</span>
        <span className="demo-site">LeetCode</span>
      </div>
      <ol className="demo-ladder" aria-hidden="true">
        {PHASES.map((p, i) => (
          <li key={p} className={i === 0 ? 'now' : ''} style={{ '--i': i } as React.CSSProperties}>
            <span />
            {p}
          </li>
        ))}
      </ol>
      <p className="demo-msg">
        {message}
        <span className="caret" aria-hidden="true" />
      </p>
      <div className={`demo-move${question ? ' on' : ''}`}>
        <span className="demo-move-label">Your move</span>
        <p>{question}</p>
      </div>
      <figcaption className="demo-foot">0 lines of code from the coach</figcaption>
    </figure>
  );
}

export default function Landing({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="landing">
      <section className="l-hero">
        <div className="l-hero-copy">
          <h1>A coding coach that never writes your code.</h1>
          <p className="l-lede">
            Dojo Coach sits beside the editor on Dojo, LeetCode and HackerRank. It reads the problem and your failing test, then asks
            the one question that gets you unstuck. You write every line.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in to see your progress
            </button>
            <a className="btn btn-quiet" href="#install">
              Get the extension
            </a>
          </div>
        </div>
        <CoachDemo />
      </section>

      <section className="l-section" aria-labelledby="ladder-title">
        <h2 id="ladder-title">Think in order, like a good engineer</h2>
        <p className="l-intro muted">
          The coach walks you up a ladder. Each step opens only when you've shown the one before in your own words. A bigger hint goes
          deeper on the same step; it never skips ahead.
        </p>
        <ol className="l-steps">
          <li>
            <b>Understand</b>
            <span>Say the problem back and work one example by hand.</span>
          </li>
          <li>
            <b>Brute force</b>
            <span>Find the slowest way that works. A correct slow answer is a real answer.</span>
          </li>
          <li>
            <b>Optimise</b>
            <span>See what the brute force repeats, and how many steps it takes at the biggest input.</span>
          </li>
          <li>
            <b>Plan</b>
            <span>Put the better idea into steps before touching the editor.</span>
          </li>
          <li>
            <b>Build</b>
            <span>Write it yourself. Stuck on syntax? It names the construct and explains it in words.</span>
          </li>
        </ol>
      </section>

      <section className="l-section l-split" aria-labelledby="fail-title">
        <div>
          <h2 id="fail-title">When a test fails, it reads the test</h2>
          <p className="muted">
            Dojo Coach sees the input, the expected output and what your code printed, and says which part it saw and which part it
            suspects. It never claims to know hidden tests.
          </p>
        </div>
        <div className="l-fail">
          <dl className="l-case">
            <div>
              <dt>Input</dt>
              <dd>nums = [3, 2, 4], target = 6</dd>
            </div>
            <div>
              <dt>Expected</dt>
              <dd>[1, 2]</dd>
            </div>
            <div className="bad">
              <dt>Your output</dt>
              <dd>[0, 0]</dd>
            </div>
          </dl>
          <p className="l-reply">
            “Your code returns [0, 0], but [1, 2] is expected. The inner-loop check lets both indices point at the same element. How could
            you make sure the two indices are different before accepting a pair?”
          </p>
        </div>
      </section>

      <section className="l-section l-promise" aria-labelledby="promise-title">
        <p className="l-zero" aria-hidden="true">
          0
        </p>
        <div>
          <h2 id="promise-title">Lines of code it will ever give you</h2>
          <p className="muted">
            Every reply passes a guard that blocks code in Python, C++, Java and JavaScript. If the model slips, it's asked again; if it
            slips twice, you get a question instead. No setting turns this off.
          </p>
        </div>
      </section>

      <section className="l-section l-grid2" aria-labelledby="where-title">
        <div>
          <h2 id="where-title">Works where you practise</h2>
          <p className="muted">
            Dojo workouts, LeetCode problems and HackerRank challenges, each with its own look. Contests, tests and the Dojo belt test are
            left completely alone.
          </p>
        </div>
        <div>
          <h2>Talks at your level</h2>
          <ul className="l-levels">
            <li>
              <b>Beginner</b> plain words, every term explained, small steps.
            </li>
            <li>
              <b>Intermediate</b> a nudge in the right direction.
            </li>
            <li>
              <b>Advanced</b> short and to the point.
            </li>
          </ul>
        </div>
      </section>

      <section className="l-section l-split" aria-labelledby="privacy-title">
        <h2 id="privacy-title">Your code stays on your computer</h2>
        <p className="muted">
          Code, hints and conversations live only in your browser. If you sign in, your account keeps your name, skill level and which
          problems you solved, with how much help each took, so this page can show your progress on any computer.
        </p>
      </section>

      <section className="l-section" id="install" aria-labelledby="install-title">
        <h2 id="install-title">Install the extension</h2>
        <ol className="l-steps l-install">
          <li>
            <b>Download</b>
            <span>
              Get the code from{' '}
              <a href={REPO} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>{' '}
              and build it: <code>cd extension &amp;&amp; npm install &amp;&amp; npm run build</code>.
            </span>
          </li>
          <li>
            <b>Load it in Chrome</b>
            <span>
              Open <code>chrome://extensions</code>, turn on Developer mode, choose Load unpacked and pick <code>extension/dist</code>.
            </span>
          </li>
          <li>
            <b>Open a problem</b>
            <span>Try it yourself first. When a run fails, the icon on the editor offers help.</span>
          </li>
        </ol>
        <div className="actions" style={{ marginTop: 28 }}>
          <button type="button" className="btn btn-primary" onClick={onSignIn}>
            Sign in to see your progress
          </button>
        </div>
      </section>

      <footer className="l-footer faint small">Built by Team Fable for Kalvium SolveX 2026.</footer>
    </div>
  );
}
