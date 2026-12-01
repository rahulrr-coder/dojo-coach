import { describe, expect, it } from 'vitest';
import { languageFromPath, looksLikeError, normalizeLanguage } from '../shared/language';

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
