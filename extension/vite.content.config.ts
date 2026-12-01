import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

// Content scripts are loaded by Chrome as classic scripts, so each one is built
// as a single self-contained IIFE. Pick the script with --mode main | isolated.
const entries: Record<string, { entry: string; file: string }> = {
  main: { entry: 'src/content/main-world.ts', file: 'content-main.js' },
  isolated: { entry: 'src/content/isolated.ts', file: 'content-isolated.js' },
};

export default defineConfig(({ mode }) => {
  const target = entries[mode];
  if (!target) throw new Error(`Unknown content script mode "${mode}"`);
  return {
    publicDir: false,
    define: { __BUILD_ID__: JSON.stringify(process.env.BUILD_ID ?? 'dev') },
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      lib: {
        entry: resolve(root, target.entry),
        formats: ['iife'],
        name: `dojoCoach_${mode}`,
        fileName: () => target.file,
      },
    },
  };
});
