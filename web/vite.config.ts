import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The profile and progress web app (docs/PLAN-web.md). A plain static build in dist/.
export default defineConfig({
  plugins: [react()],
});
