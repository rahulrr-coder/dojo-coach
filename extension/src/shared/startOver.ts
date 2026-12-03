// "Start over": forget everything Dojo Coach saved about ONE problem, so it can be tried
// fresh (and the demo re-recorded). Dojo's own editor code is never touched.

import { attemptKey } from './attempt';
import type { Language } from './language';
import { memoryKey } from './memory';
import { resolveKey } from './resolve';
import { solvedKey } from './solved';
import { threadKey } from './thread';

const LANGUAGES: Language[] = ['python', 'cpp', 'java', 'javascript'];

export function startOverKeys(id: string): string[] {
  return [memoryKey(id), threadKey(id), solvedKey(id), resolveKey(id), ...LANGUAGES.map((l) => attemptKey(id, l))];
}

export function startOver(id: string): Promise<void> {
  return chrome.storage.local.remove(startOverKeys(id));
}
