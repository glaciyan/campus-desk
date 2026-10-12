import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Injects a preload for the primary (latin) Figtree variable font into
 * index.html. Without it the woff2 is only discovered after the CSS has
 * been downloaded and parsed, delaying first text render.
 */
function preloadFont(): Plugin {
  return {
    name: 'preload-figtree',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        for (const file of Object.values(ctx.bundle ?? {})) {
          if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue;
          const source = typeof file.source === 'string' ? file.source : '';
          // latin, not latin-ext: that one stays behind its unicode-range.
          const match = /url\((['"]?)([^'")]*(?:^|[^-])figtree-latin-wght[^'")]*\.woff2)\1\)/.exec(source);
          if (!match) continue;
          const tag = `<link rel="preload" href="${match[2]}" as="font" type="font/woff2" crossorigin>`;
          return html.replace('</head>', `  ${tag}\n  </head>`);
        }
        return html;
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadFont()],
  server: {
    // The app talks to the API on its own origin (session cookie is
    // SameSite=Strict); in dev, forward it to `pnpm dev:worker`.
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
