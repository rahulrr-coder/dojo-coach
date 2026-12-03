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

export function normalizeLanguage(raw: string | null | undefined): Language | null {
  if (!raw) return null;
  return ALIASES[raw.trim().toLowerCase()] ?? null;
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
