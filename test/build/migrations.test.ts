/**
 * D1 migrations through the real Wrangler CLI, the way the deploy workflows
 * run them (`wrangler d1 migrations apply ... --remote`), here against a
 * local database in a temp directory. test/worker/migrations.test.ts covers
 * every upgrade path in depth; this checks that Wrangler itself (its config
 * parsing, migration discovery, statement splitting and bookkeeping) still
 * agrees with our files after an upgrade.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const MIGRATIONS = join(ROOT, 'worker/migrations');
const FILES = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const temp: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'campus-desk-d1-'));
  temp.push(dir);
  return dir;
};
afterAll(() => temp.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function wrangler(cwd: string, args: string[]): string {
  try {
    return execFileSync(join(ROOT, 'node_modules/.bin/wrangler'), args, {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' },
    });
  } catch (err) {
    const { stdout, stderr } = err as { stdout?: string; stderr?: string };
    throw new Error(`wrangler ${args.join(' ')} failed:\n${stdout ?? ''}\n${stderr ?? ''}`);
  }
}

const apply = (cwd: string, database: string, persist: string, env: string) =>
  wrangler(cwd, ['d1', 'migrations', 'apply', database, '--local', '--persist-to', persist, `--env=${env}`]);

function query<T>(cwd: string, database: string, persist: string, env: string, sql: string): T[] {
  const out = wrangler(cwd, ['d1', 'execute', database, '--local', '--persist-to', persist, `--env=${env}`, '--json', '--command', sql]);
  const parsed = JSON.parse(out.slice(out.indexOf('['))) as { results: T[]; success: boolean }[];
  expect(parsed.every((r) => r.success)).toBe(true);
  return parsed.flatMap((r) => r.results);
}

describe('wrangler d1 migrations apply', () => {
  // Production (top level) and preview (`[env.preview]`) each name their own database.
  for (const [env, database] of [
    ['', 'study-kanban'],
    ['preview', 'study-kanban-preview'],
  ]) {
    it(`migrates a new ${env || 'production'} database with wrangler.toml as it is`, () => {
      const persist = tempDir();
      apply(ROOT, database, persist, env);
      const applied = query<{ name: string }>(ROOT, database, persist, env, 'SELECT name FROM d1_migrations ORDER BY id');
      expect(applied.map((r) => r.name)).toEqual(FILES);
      const tables = query<{ name: string }>(ROOT, database, persist, env, "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
      expect(tables.map((r) => r.name)).toEqual(expect.arrayContaining(['users', 'sessions', 'vault_entries', 'rate_limits', 'mensa_feeds']));

      // The next deploy finds nothing to do.
      expect(apply(ROOT, database, persist, env)).toMatch(/No migrations to apply/);
    });
  }

  it('applies the newest migration to a database that already has data', () => {
    // A project whose migrations folder first holds all but the newest file,
    // like production before the next deploy.
    const project = tempDir();
    const dir = join(project, 'migrations');
    mkdirSync(dir);
    writeFileSync(
      join(project, 'wrangler.toml'),
      [
        'name = "migration-check"',
        `compatibility_date = ${JSON.stringify(/compatibility_date\s*=\s*"([^"]+)"/.exec(readFileSync(join(ROOT, 'wrangler.toml'), 'utf8'))![1])}`,
        '[[d1_databases]]',
        'binding = "DB"',
        'database_name = "check"',
        'database_id = "00000000-0000-0000-0000-000000000000"',
        'migrations_dir = "migrations"',
        '',
      ].join('\n')
    );
    const persist = join(project, 'state');
    const older = FILES.slice(0, -1);
    for (const file of older) copyFileSync(join(MIGRATIONS, file), join(dir, file));
    if (older.length) apply(project, 'check', persist, '');

    const tables = query<{ name: string }>(project, 'check', persist, '', "SELECT name FROM sqlite_master WHERE type = 'table'").map(
      (r) => r.name
    );
    const hasAccounts = tables.includes('users') && tables.includes('sessions');
    if (hasAccounts) {
      query(
        project,
        'check',
        persist,
        '',
        `INSERT INTO users (id, username, kdf_salt, kdf_iterations, auth_verifier, key_bundle_iv, key_bundle_ciphertext, sign_public_key, created_at, updated_at)
           VALUES ('user-1', 'ada', 's', 600000, 'v', 'i', 'c', 'p', 1, 1);
         INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ('t', 'user-1', 1, 2);`
      );
    }

    copyFileSync(join(MIGRATIONS, FILES.at(-1)!), join(dir, FILES.at(-1)!));
    const output = apply(project, 'check', persist, '');
    expect(output).toContain(FILES.at(-1)!);
    expect(query<{ name: string }>(project, 'check', persist, '', 'SELECT name FROM d1_migrations ORDER BY id').map((r) => r.name)).toEqual(FILES);
    if (hasAccounts) {
      expect(query(project, 'check', persist, '', 'SELECT id, username FROM users')).toEqual([{ id: 'user-1', username: 'ada' }]);
      expect(query(project, 'check', persist, '', 'SELECT token_hash, user_id FROM sessions')).toEqual([{ token_hash: 't', user_id: 'user-1' }]);
    }
  });
});
