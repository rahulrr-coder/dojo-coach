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

const css = (v: Record<string, string | number>) => v as React.CSSProperties;

function Ladder({ now }: { now: number }) {
  return (
    <ol className="ladder" aria-hidden="true">
      {PHASES.map((p, i) => (
        <li key={p} className={i < now ? 'done' : i === now ? 'now' : ''}>
          <span />
          <b>{p}</b>
        </li>
      ))}
    </ol>
  );
}

function Win({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="panel win">
      <div className="win-bar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="win-url">{url}</span>
      </div>
      <div className="win-body">{children}</div>
    </div>
  );
}

function CoachDemo() {
  const message = useTypewriter(DEMO_MESSAGE, 900);
  const question = useTypewriter(DEMO_QUESTION, 900 + DEMO_MESSAGE.length * 22 + 300);
  return (
    <figure className="panel win demo" aria-label="Example: the coach on LeetCode's Two Sum asks a question instead of giving code">
      <div className="win-bar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="win-url">leetcode.com/problems/two-sum</span>
      </div>
      <div className="win-body">
        <div className="demo-head">
          <img src="/favicon.png" alt="" width={22} height={22} />
          <span className="demo-title">Two Sum</span>
          <span className="chip demo-site" style={css({ '--c': 'var(--leetcode)' })}>
            <i className="dot" /> LeetCode
          </span>
        </div>
        <Ladder now={0} />
        <p className="demo-msg">
          {message}
          <span className="caret" aria-hidden="true" />
        </p>
        <div className={`move${question ? ' on' : ''}`}>
          <span className="move-label">Your move</span>
          <p>{question}</p>
        </div>
        <figcaption className="demo-foot">
          <span>Real coach reply</span>
          <span>0 lines of code</span>
        </figcaption>
      </div>
    </figure>
  );
}

const SITE_CARDS = [
  { site: 'dojo', name: 'Dojo Coach', url: 'kalvium.community/dojo/workout', hex: '#EF3837', what: 'Dojo workouts, with required checks read too.' },
  { site: 'leetcode', name: 'LeetCode Coach', url: 'leetcode.com/problems/…', hex: '#FFC01E', what: 'Problem pages, with the result panel after you run.' },
  { site: 'hackerrank', name: 'HackerRank Coach', url: 'hackerrank.com/challenges/…/problem', hex: '#00EA64', what: 'Challenge pages, with the stdin, stdout and compiler blocks.' },
];

const FAQ = [
  ['Does it write my code?', 'No. Every reply passes a guard that blocks code in Python, C++, Java and JavaScript. If the model slips, it is asked again; if it slips twice, you get a question instead. No setting turns this off.'],
  ['Which sites does it work on?', 'Dojo workouts, LeetCode problem pages and HackerRank challenge pages, each with its own look. Nothing else for now.'],
  ['What data leaves my browser?', 'Your code, the hints and your chats with the coach stay in your browser. Only when you sign in, your display name, skill level and solve records (site, problem, language, hints used, time to solve) sync to your account.'],
  ['Which languages does it understand?', 'Python, C++, Java and JavaScript (Node.js). On LeetCode and HackerRank, any other language gets a short note that it is not supported yet.'],
  ['Do I need an API key?', 'Not to try it. The extension is free during the pilot and uses the coach we host. Bring your own key is planned as a paid option and is not on sale yet.'],
  ['Is it allowed on contests and tests?', 'It stays completely idle on them: Dojo belt tests, LeetCode contests, HackerRank contests and tests, and any proctored assessment. No page reading, no icon. Practice pages only.'],
];

export default function Landing({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="landing">
      <section className="l-hero" aria-labelledby="hero-title">
        <div>
          <h1 id="hero-title">
            Get unstuck. <em>Write every line</em> yourself.
          </h1>
          <p className="l-lede">
            Dojo Coach sits beside the editor on Dojo, LeetCode and HackerRank. It reads the problem and your failing test, then asks
            the one question that gets you moving. It never writes your code.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in
            </button>
            <a className="btn btn-quiet" href="#install">
              Get the extension
            </a>
          </div>
          <p className="l-trust">
            <span><i className="dot" style={css({ '--c': 'var(--dojo)' })} /> Dojo</span>
            <span><i className="dot" style={css({ '--c': 'var(--leetcode)' })} /> LeetCode</span>
            <span><i className="dot" style={css({ '--c': 'var(--hackerrank)' })} /> HackerRank</span>
            <span>Free to try during the pilot</span>
          </p>
        </div>
        <CoachDemo />
      </section>

      <section className="l-section" aria-labelledby="how-title">
        <h2 id="how-title">Try first. Then think in order.</h2>
        <p className="l-intro muted">Help stays off until you have written your own code and run it. After that, the coach climbs with you.</p>
        <ol className="flow">
          <li data-n="1">
            <div>
              <h3>You try it first</h3>
              <p>The coach stays quiet until you have run your own code. When a run fails, a small popup offers help on the editor.</p>
            </div>
            <Win url="Your editor, your code">
              <div className="run-row" aria-hidden="true">
                <span className="fakebtn">Run</span>
                <span className="fail-chip">2 / 5 tests passed</span>
              </div>
              <div className="pop">
                <img src="/favicon.png" alt="" width={20} height={20} /> Stuck? I can help.
              </div>
              <p className="caption">Illustration</p>
            </Win>
          </li>
          <li data-n="2">
            <div>
              <h3>The thinking ladder</h3>
              <p>
                Understand, brute force, optimise, plan, build. A step opens only when you have shown the one before in your own words. A
                bigger hint goes deeper on the same step and never skips ahead. The coach asks for the brute force first and celebrates it.
              </p>
            </div>
            <Win url="Coach panel">
              <Ladder now={1} />
              <p className="demo-msg" style={{ minHeight: 0 }}>
                Every correct slow answer is a real answer.
              </p>
              <div className="move">
                <span className="move-label">Your move</span>
                <p>Describe the slowest way that still works.</p>
              </div>
              <p className="caption">Illustration</p>
            </Win>
          </li>
          <li data-n="3">
            <div>
              <h3>Why did it fail?</h3>
              <p>
                It reads the real failing test: input, expected output and what your code printed. It says what it saw and what it only
                suspects, and never claims to know hidden tests.
              </p>
            </div>
            <Win url="Coach panel, after a failing run">
              <dl className="case">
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
              <p className="reply">
                <span className="tag obs">observed</span>
                Your code returns [0, 0], but [1, 2] is expected. <span className="tag lik">likely</span>The inner-loop check lets both
                indices point at the same element. How could you make sure the two indices are different before accepting a pair?
              </p>
            </Win>
          </li>
          <li data-n="4">
            <div>
              <h3>A win screen with your belt</h3>
              <p>When the tests pass you see your score, hints used and runs, and a new strip on your belt: gold if you solved it on your own, coral if you needed hints.</p>
            </div>
            <Win url="Win screen">
              <div className="winscreen">
                <b style={{ fontSize: 20 }}>Solved</b>
                <div className="win-kpis">
                  <div><b>2</b><span>hints used</span></div>
                  <div><b>3</b><span>runs</span></div>
                  <div className="zero-k"><b>0</b><span>lines from the coach</span></div>
                </div>
                <div className="belt" aria-hidden="true" style={{ height: 28, padding: 5 }}>
                  {[0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0].map((h, i) => (
                    <span key={i} className={`knot ${h ? 'helped' : 'own'}`} style={css({ '--i': i })} />
                  ))}
                </div>
              </div>
              <p className="caption">Sample numbers</p>
            </Win>
          </li>
        </ol>
      </section>

      <section className="l-section" aria-labelledby="sites-title">
        <h2 id="sites-title">One coach, three sites</h2>
        <p className="l-intro muted">Each site gets its own colour so you always know where you are. We use the colours, never the logos.</p>
        <div className="sites-l">
          {SITE_CARDS.map((s) => (
            <article key={s.site} className="panel skin" data-site={s.site}>
              <div className="win-bar" aria-hidden="true">
                <i />
                <i />
                <i />
                <span className="win-url">{s.url}</span>
              </div>
              <div className="skin-body">
                <div className="skin-name">
                  <i className="dot" style={css({ '--c': s.hex })} /> {s.name}
                </div>
                <Ladder now={2} />
                <div className="skin-line k" />
                <div className="skin-line" />
                <p className="muted">{s.what}</p>
                <span className="skin-hex">{s.hex}</span>
              </div>
            </article>
          ))}
        </div>
        <p className="skin-note">
          Practice pages only. Contests, tests, assessments and the Dojo belt test are left completely alone: the extension does not
          read them or show an icon there.
        </p>
      </section>

      <section className="l-section" aria-labelledby="promise-title">
        <div className="promise">
          <p className="zero" aria-hidden="true">
            0
          </p>
          <div>
            <h2 id="promise-title">Lines of code it will ever give you</h2>
            <p className="muted">
              A guard checks every reply before you see it. If it finds code, the model is asked again. If it slips twice, you get a
              question instead of an answer. No setting turns this off.
            </p>
            <div className="guard" aria-label="How the guard works">
              <div><b>reply</b>from the model</div>
              <span aria-hidden="true">→</span>
              <div><b>guard</b>looks for code</div>
              <span aria-hidden="true">→</span>
              <div><b>code found</b>ask again, then a question</div>
            </div>
            <div className="langs-l" aria-label="Guarded languages">
              {['Python', 'C++', 'Java', 'JavaScript'].map((l) => (
                <span className="chip" key={l}>{l}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="l-section" aria-labelledby="levels-title">
        <h2 id="levels-title">It talks at your level</h2>
        <p className="l-intro muted">You pick once and can change it any time. It changes how the coach talks, never what it gives away.</p>
        <div className="levels">
          {[
            ['Beginner', 'Plain words, every term explained, small steps, early help with the language.', 3],
            ['Intermediate', 'A nudge in the right direction.', 2],
            ['Advanced', 'Short and to the point. No language help unless you ask.', 1],
          ].map(([name, text, n]) => (
            <div className="level" key={name as string}>
              <h3>{name}</h3>
              <p>{text}</p>
              <span className="meter" aria-hidden="true">
                {[1, 2, 3].map((i) => (
                  <i key={i} className={i <= (n as number) ? 'on' : ''} />
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="l-note">The bars show how much explanation you get.</p>
      </section>

      <section className="l-section" aria-labelledby="progress-title">
        <div className="split">
          <div>
            <h2 id="progress-title">Your progress, as a belt</h2>
            <p className="muted">One strip per problem you solve. Gold means on your own, coral means with hints. Over time the belt tells the truth about what you can do alone.</p>
            <ul className="bullets">
              <li><b>By-language stats:</b> solved, solved on your own, hints per problem and how deep you needed to go.</li>
              <li><b>Squads and leaderboards</b> that reward solving on your own, not solving fast. Coming with squads.</li>
            </ul>
          </div>
          <div className="panel mock-belt" role="img" aria-label="Sample belt with mostly gold strips, language bars, and a squads placeholder">
            <div className="belt" aria-hidden="true">
              {[0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0].map((h, i) => (
                <span key={i} className={`knot ${h ? 'helped' : 'own'}`} style={css({ '--i': i })} />
              ))}
            </div>
            {[['Python', 70], ['C++', 45], ['Java', 30]].map(([l, w]) => (
              <div className="mini-lang" key={l as string} aria-hidden="true">
                <span>{l}</span>
                <span className="lang-bar">
                  <i className="own" style={{ width: `${(w as number) * 0.8}%` }} />
                  <i className="helped" style={{ width: `${(w as number) * 0.2}%` }} />
                </span>
              </div>
            ))}
            <div className="squads">
              <span>Squads and leaderboards</span>
              <span className="soon">coming with squads</span>
            </div>
            <p className="caption">Sample data</p>
          </div>
        </div>
      </section>

      <section className="l-section" aria-labelledby="privacy-title">
        <h2 id="privacy-title">Your code stays in your browser</h2>
        <p className="l-intro muted">Nothing you write or say to the coach is stored on our side.</p>
        <div className="privacy">
          <div className="panel priv local">
            <h3><i className="dot" /> Stays in your browser</h3>
            <ul>
              <li>Your code</li>
              <li>The hints you were shown</li>
              <li>Your conversations with the coach</li>
            </ul>
          </div>
          <div className="panel priv sync">
            <h3><i className="dot" style={css({ '--c': 'var(--cool)' })} /> Syncs when you sign in</h3>
            <ul>
              <li>Your display name</li>
              <li>Your skill level</li>
              <li>Solve records: site, problem, language, hints used, time to solve</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="l-section" id="pricing" aria-labelledby="pricing-title">
        <h2 id="pricing-title">Pricing</h2>
        <span className="soon pricing-flag">Launch pricing — coming soon</span>
        <p className="l-intro muted">Nothing is on sale yet. The extension is free to try during the pilot.</p>
        <div className="plans">
          <div className="panel plan">
            <h3>Credits</h3>
            <p className="price"><b>$5</b><span>for 1,000 credits</span></p>
            <ul>
              <li>Valid for 1 year</li>
              <li>Used per hint</li>
              <li>Hosted AI, no key needed</li>
            </ul>
          </div>
          <div className="panel plan feat">
            <h3>Bring your own key</h3>
            <p className="price"><b>$25</b><span>once, lifetime</span></p>
            <ul>
              <li>Use your own API key</li>
              <li>All product updates</li>
            </ul>
          </div>
          <div className="panel plan">
            <h3>Campus</h3>
            <p className="price"><b>For colleges</b></p>
            <ul>
              <li>For colleges and bootcamps</li>
            </ul>
            <a className="btn btn-quiet" href={`${REPO}/issues`} target="_blank" rel="noopener noreferrer">
              Talk to us
            </a>
          </div>
        </div>
      </section>

      <section className="l-section" id="faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions</h2>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="l-section" id="install" aria-labelledby="install-title">
        <h2 id="install-title">Install the extension</h2>
        <ol className="install">
          <li className="panel">
            <b>Get the code</b>
            <span>
              Clone it from{' '}
              <a href={REPO} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>{' '}
              and build it: <code>cd extension &amp;&amp; npm install &amp;&amp; npm run build</code>
            </span>
          </li>
          <li className="panel">
            <b>Load it in Chrome</b>
            <span>
              Open <code>chrome://extensions</code>, turn on Developer mode, choose Load unpacked and pick <code>extension/dist</code>.
            </span>
          </li>
          <li className="panel">
            <b>Open a problem</b>
            <span>Try it yourself first. When a run fails, the icon on the editor offers help.</span>
          </li>
        </ol>
        <div className="panel cta-band">
          <h2>See your belt grow with every solve.</h2>
          <button type="button" className="btn btn-primary" onClick={onSignIn}>
            Sign in
          </button>
        </div>
      </section>

      <footer className="l-footer faint small">
        <span>Built by Team Fable for Kalvium SolveX 2026.</span>
        <a href={REPO} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </footer>
    </div>
  );
}
