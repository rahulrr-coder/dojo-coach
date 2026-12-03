import { describe, expect, it } from 'vitest';
import { languageFromPath, looksLikeError, normalizeLanguage, resolveLanguage, unsupportedLanguageNote } from '../shared/language';

describe('normalizeLanguage: HackerRank picker names', () => {
  it.each([
    ['Python 3', 'python'],
    ['Python', 'python'],
    ['PyPy3', 'python'],
    ['C++14', 'cpp'],
    ['C++20', 'cpp'],
    ['C++ 17', 'cpp'],
    ['Java 8', 'java'],
    ['Java 15', 'java'],
    ['JavaScript (Node.js)', 'javascript'],
  ])('%s -> %s', (raw, expected) => expect(normalizeLanguage(raw)).toBe(expected));

  it.each(['C', 'C#', 'Java 8 and more', 'TypeScript', 'Go', 'constructor', 'toString', ''])('%s is not supported', (raw) =>
    expect(normalizeLanguage(raw)).toBeNull(),
  );
});

describe('normalizeLanguage', () => {
  it('maps aliases to the four languages', () => {
    expect(normalizeLanguage('Python3')).toBe('python');
    expect(normalizeLanguage('C++')).toBe('cpp');
    expect(normalizeLanguage('cpp')).toBe('cpp');
    expect(normalizeLanguage('Java')).toBe('java');
    expect(normalizeLanguage('nodejs')).toBe('javascript');
    expect(normalizeLanguage('js')).toBe('javascript');
  });
  it('returns null for unknown or empty values', () => {
    expect(normalizeLanguage('ruby')).toBeNull();
    expect(normalizeLanguage('')).toBeNull();
    expect(normalizeLanguage(null)).toBeNull();
  });
});

describe('languageFromPath', () => {
  it('reads the language from a workout URL', () => {
    expect(languageFromPath('/dojo/workout/java')).toBe('java');
    expect(languageFromPath('/dojo/workout/C%2B%2B')).toBe('cpp');
    expect(languageFromPath('/dojo/workout/python/12')).toBe('python');
  });
  it('returns null otherwise', () => {
    expect(languageFromPath('/dojo/belt')).toBeNull();
    expect(languageFromPath('/dojo/workout/cobol')).toBeNull();
  });
});

describe('looksLikeError', () => {
  it('detects errors in all four languages', () => {
    expect(looksLikeError('Traceback (most recent call last):\n  File "a.py"')).toBe(true);
    expect(looksLikeError('Exception in thread "main" java.lang.NullPointerException')).toBe(true);
    expect(looksLikeError('main.cpp:5:3: error: expected ;')).toBe(true);
    expect(looksLikeError('ReferenceError: x is not defined')).toBe(true);
  });
  it('does not flag normal output', () => {
    expect(looksLikeError('42')).toBe(false);
    expect(looksLikeError('')).toBe(false);
  });
});

describe('resolveLanguage (hard rule 6)', () => {
  it("uses Monaco's id first, then the page", () => {
    expect(resolveLanguage('cpp', 'Python3', 'leetcode')).toEqual({ language: 'cpp', supported: true });
    expect(resolveLanguage(null, 'Java', 'leetcode')).toEqual({ language: 'java', supported: true });
    expect(resolveLanguage('plaintext', 'JavaScript', 'hackerrank')).toEqual({ language: 'javascript', supported: true });
  });

  it('on LeetCode and HackerRank any other language is unsupported', () => {
    expect(resolveLanguage('go', 'Go', 'leetcode').supported).toBe(false);
    expect(resolveLanguage('rust', null, 'hackerrank').supported).toBe(false);
    expect(resolveLanguage(null, null, 'leetcode').supported).toBe(false);
  });

  it('Dojo keeps its old fallback to Python', () => {
    expect(resolveLanguage(null, null, 'dojo')).toEqual({ language: 'python', supported: true });
    expect(resolveLanguage('go', null, 'dojo')).toEqual({ language: 'python', supported: true });
  });

  it('the unsupported note names the four languages', () => {
    expect(unsupportedLanguageNote()).toBe(
      'Dojo Coach supports Python, C++, Java and JavaScript. Switch the editor language to get coaching.',
    );
    expect(unsupportedLanguageNote('LeetCode Coach')).toContain('LeetCode Coach supports');
  });
});
