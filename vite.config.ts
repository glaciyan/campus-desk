import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // The app talks to the API on its own origin (session cookie is
    // SameSite=Strict); in dev, forward it to `pnpm dev:worker`.
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
