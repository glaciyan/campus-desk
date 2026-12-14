/**
 * The two runtime modules the Worker tests use, typed just as far as they are
 * used. (@cloudflare/workers-types would clash with the DOM types the rest of
 * the project is checked against.)
 */
declare module 'cloudflare:workers' {
  export const env: import('../../worker/http').Env & {
    TEST_MIGRATIONS: import('@cloudflare/vitest-plugin').D1Migration[];
    /** An empty database for test/worker/migrations.test.ts. */
    MIGRATIONS_DB: import('../../worker/http').Env['DB'];
  };
  /** The Worker under test (wrangler `main`), in the same isolate as the tests. */
  export const exports: { default: { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> } };
}

declare module 'cloudflare:test' {
  export function applyD1Migrations(
    db: unknown,
    migrations: import('@cloudflare/vitest-plugin').D1Migration[],
    migrationsTableName?: string
  ): Promise<void>;
}
