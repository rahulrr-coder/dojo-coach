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
