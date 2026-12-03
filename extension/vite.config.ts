import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { BUILD_LABEL, buildDefines, VERSION } from './buildInfo';

const root = fileURLToPath(new URL('.', import.meta.url));

// Builds the side panel page and the background service worker into dist/.
// Content scripts are built separately (vite.content.config.ts) because
// Chrome loads them as classic scripts, so they must be single IIFE files.
export default defineConfig({
  plugins: [
    react(),
    {
      // Stamps the package version and build time into dist/manifest.json.
      name: 'stamp-manifest',
      closeBundle() {
        const file = resolve(root, 'dist/manifest.json');
        const manifest = JSON.parse(readFileSync(file, 'utf8'));
        manifest.version = VERSION;
        manifest.version_name = BUILD_LABEL.slice(1);
        writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
      },
    },
  ],
  define: buildDefines,
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: resolve(root, 'sidepanel.html'),
        background: resolve(root, 'src/background.ts'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
