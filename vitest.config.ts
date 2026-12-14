import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * `pnpm test` runs three projects:
 *
 *   worker  the API in the real Workers runtime (workerd) with a local D1
 *           database migrated from worker/migrations
 *   dom     React components and the CodeMirror note editor in jsdom
 *   build   `vite build` and `wrangler deploy --dry-run`, then checks the output;
 *           `wrangler d1 migrations apply` on local databases
 */
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            main: './worker/index.ts',
            // The real config: compatibility date and the D1 binding come from it.
            wrangler: { configPath: './wrangler.toml' },
            miniflare: {
              // A second, empty database for test/worker/migrations.test.ts, which
              // migrates it step by step (DB itself is fully migrated by setup.ts).
              d1Databases: { MIGRATIONS_DB: 'migrations-test' },
              // Fixed test values; they win over a developer's .dev.vars.
              bindings: {
                SERVER_SECRET: 'test-secret-0123456789abcdefghijklmnopqrstuvwxyz',
                INVITE_CODES: 'test-invite, second-invite',
                TEST_MIGRATIONS: await readD1Migrations('./worker/migrations'),
              },
            },
          })),
        ],
        test: {
          name: 'worker',
          include: ['test/worker/**/*.test.ts'],
          setupFiles: ['./test/worker/setup.ts'],
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'dom',
          include: ['test/dom/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./test/dom/setup.ts'],
        },
      },
      {
        test: {
          name: 'build',
          include: ['test/build/**/*.test.ts'],
          environment: 'node',
          // Builds the app and bundles the Worker once, before the checks.
          globalSetup: ['./test/build/globalSetup.ts'],
          testTimeout: 120_000,
        },
      },
    ],
  },
});
