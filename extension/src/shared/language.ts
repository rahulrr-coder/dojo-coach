// The four languages Dojo offers. Values match the backend's `challenge.language`.

export type Language = 'python' | 'cpp' | 'java' | 'javascript';

const ALIASES: Record<string, Language> = {
  python: 'python',
  python3: 'python',
  py: 'python',
  cpp: 'cpp',
  'c++': 'cpp',
  cplusplus: 'cpp',
  java: 'java',
  javascript: 'javascript',
  js: 'javascript',
  node: 'javascript',
  nodejs: 'javascript',
  'node.js': 'javascript',
};

// Picker labels with versions: "Python 3", "C++14", "C++20", "Java 8", "Java 15", "JavaScript (Node.js)".
// The version number (and a trailing "(Node.js)") is stripped; "C" and "C#" stay unsupported.
const VERSIONED: Array<[RegExp, Language]> = [
  [/^(?:python|pypy)\s*\d*(?:\.\d+)*$/, 'python'],
  [/^c\+\+\s*\d*$/, 'cpp'],
  [/^java\s*\d*$/, 'java'],
  [/^(?:javascript|js)\s*\((?:node\.?js)\)$/, 'javascript'],
];

export function normalizeLanguage(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  const exact = Object.prototype.hasOwnProperty.call(ALIASES, key) ? ALIASES[key] : undefined;
  if (exact) return exact;
  return VERSIONED.find(([re]) => re.test(key))?.[1] ?? null;
}

// Dojo runs one workout per language, e.g. /dojo/workout/python.
export function languageFromPath(pathname: string): Language | null {
  const match = pathname.match(/^\/dojo\/workout\/([^/?#]+)/);
  return match ? normalizeLanguage(decodeURIComponent(match[1])) : null;
}

// True when a test's output is an error report rather than program output, in any
// of the four languages (Python traceback, Java exception, compiler or JS error).
export function looksLikeError(output: string): boolean {
  const text = output.trimStart();
  if (!text) return false;
  return /^(Traceback \(most recent call last\)|Exception in thread|Segmentation fault|Main\.java:\d+: error|[\w./-]+\.(cpp|cc|h|java|js|py):\d+(:\d+)?:?\s*(fatal )?error|(\w+Error|\w+Exception)\b[:\s])/m.test(
    text,
  );
}

export const LANGUAGE_LABELS: Record<Language, string> = {
  python: 'Python',
  cpp: 'C++',
  java: 'Java',
  javascript: 'JavaScript',
};

// Monaco's language id first, then the page's own hint (Dojo: the workout URL; other sites: the
// language picker). No match means "not supported" (hard rule 6), except on Dojo, which only offers our
// four languages and keeps its old fallback to Python.
export function resolveLanguage(
  monacoId: string | null | undefined,
  pageRaw: string | null | undefined,
  site: 'dojo' | 'leetcode' | 'hackerrank',
): { language: Language; supported: boolean } {
  const found = normalizeLanguage(monacoId) ?? normalizeLanguage(pageRaw);
  return { language: found ?? 'python', supported: !!found || site === 'dojo' };
}

// Shown instead of coaching when the editor is set to another language (LeetCode, HackerRank).
export const unsupportedLanguageNote = (name = 'Dojo Coach') =>
  `${name} supports Python, C++, Java and JavaScript. Switch the editor language to get coaching.`;
