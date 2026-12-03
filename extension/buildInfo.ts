import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// One version label per `npm run build`, e.g. "v0.2.0 · 3 Dec 16:42". It is stamped into
// dist/manifest.json as `version_name` (shown in chrome://extensions) and named in the panel's stale-tab warning,
// so you can tell which build a tab is running.
const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'));

export const VERSION: string = pkg.version;
export const BUILD_ID = process.env.BUILD_ID ?? 'dev';

function builtAt(): string {
  const seconds = Number(BUILD_ID);
  if (!Number.isFinite(seconds)) return 'dev';
  const d = new Date(seconds * 1000);
  const month = d.toLocaleString('en-GB', { month: 'short' });
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${d.getDate()} ${month} ${time}`;
}

export const BUILD_LABEL = `v${VERSION} · ${builtAt()}`;

export const buildDefines = {
  __BUILD_ID__: JSON.stringify(BUILD_ID),
  __BUILD_LABEL__: JSON.stringify(BUILD_LABEL),
};
