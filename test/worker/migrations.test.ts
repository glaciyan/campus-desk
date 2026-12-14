/**
 * D1 migrations (worker/migrations): every upgrade path a database can take,
 * with data in it. Runs on MIGRATIONS_DB, a second database that each test
 * empties first; env.DB (fully migrated by setup.ts) is not touched.
 *
 * A new migration is covered automatically: it is applied on top of every
 * older schema, and the rows the tests seed must survive it. A new table
 * needs one representative row in SEED below (the test says so).
 */
import { applyD1Migrations } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../fixtures/vault-v2.json';
import { env, freshIp, INVITE, randomBase64 } from './helpers';

const db = env.MIGRATIONS_DB;
const ALL = env.TEST_MIGRATIONS;
const NOW = 1_765_000_000_000;

type Row = Record<string, string | number | null>;

/** Tables D1 or the migration runner own, not the app. */
const internal = (name: string) => /^(sqlite_|_cf_|d1_migrations$)/.test(name);

/**
 * One row per app table, parents first (users before the tables that point
 * at it). A row is inserted with only the columns its table has at that
 * schema version.
 */
const SEED: Record<string, Row> = {
  vaults: {
    id: 'vault-1',
    salt: 'c2FsdA==',
    iterations: 600_000,
    iv: 'aXYxMjM0NTY3ODkw',
    ciphertext: 'Y2lwaGVydGV4dA==',
    updated_at: NOW,
    revision: 7,
    snapshot_iv: 'c25hcGl2',
    snapshot_ciphertext: 'c25hcGN0',
    snapshot_seq: 5,
  },
  vault_deltas: { seq: 6, iv: 'ZGl2', ciphertext: 'ZGN0', created_at: NOW },
  users: {
    id: 'user-1',
    username: 'ada',
    kdf_salt: 'c3R1ZHkta2FuYmFuLXNhbHQ=',
    kdf_iterations: 600_000,
    auth_verifier: 'dmVyaWZpZXI=',
    key_bundle_iv: 'aXYxMjM0NTY3ODkw',
    key_bundle_ciphertext: 'YnVuZGxl',
    sign_public_key: 'cHVibGlj',
    created_at: NOW,
    updated_at: NOW,
  },
  sessions: { token_hash: 'dG9rZW4=', user_id: 'user-1', created_at: NOW, expires_at: NOW + 1000 },
  vault_entries: {
    user_id: 'user-1',
    seq: 1,
    kind: 'snapshot',
    prev_hash: 'genesis',
    hash: 'aGFzaA==',
    iv: 'aXYxMjM0NTY3ODkw',
    ciphertext: 'Y3Q=',
    sig: 'c2ln',
    size: 4,
    created_at: NOW,
  },
  rate_limits: { key: 'auth-ip:203.0.113.9', window_start: NOW, count: 3 },
  mensa_cache: { id: 1, payload: '{"days":[]}', fetched_at: NOW, attempted_at: NOW + 1 },
  mensa_feeds: { mensa: 'giessberg', payload: '{"v":2,"days":[]}', fetched_at: NOW, attempted_at: NOW },
};

/** Applies the first `count` migrations (all of them by default). */
const migrate = (count = ALL.length) => applyD1Migrations(db, ALL.slice(0, count));

async function tables(): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all<{ name: string }>();
  return results.map((r) => r.name).filter((name) => !internal(name));
}

interface Column {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

const columns = async (table: string) =>
  (await db.prepare(`PRAGMA table_info(${table})`).all<Column>()).results.map(({ name, type, notnull, dflt_value, pk }) => ({
    name,
    type,
    notnull,
    dflt_value,
    pk,
  }));

/** Tables, columns, indexes and foreign keys: what the Worker's SQL depends on. */
async function schema() {
  const out: Record<string, unknown> = {};
  for (const table of await tables()) {
    const { results: indexes } = await db
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .bind(table)
      .all<{ name: string; sql: string }>();
    const { results: keys } = await db.prepare(`PRAGMA foreign_key_list(${table})`).all<Record<string, unknown>>();
    out[table] = {
      columns: await columns(table),
      indexes,
      foreignKeys: keys.map(({ table: parent, from, to, on_delete }) => ({ parent, from, to, on_delete })),
    };
  }
  return out;
}

const rows = async (table: string) => (await db.prepare(`SELECT * FROM ${table}`).all<Row>()).results;

/** Inserts SEED rows into the tables that exist now; returns what went in. */
async function seed(): Promise<Record<string, Row>> {
  const present = await tables();
  const missing = present.filter((table) => !(table in SEED));
  expect(missing, 'add a representative row for these new tables to SEED in this file').toEqual([]);
  const inserted: Record<string, Row> = {};
  for (const [table, row] of Object.entries(SEED)) {
    if (!present.includes(table)) continue;
    const have = new Set((await columns(table)).map((c) => c.name));
    const picked = Object.fromEntries(Object.entries(row).filter(([column]) => have.has(column)));
    const names = Object.keys(picked);
    await db
      .prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
      .bind(...Object.values(picked))
      .run();
    inserted[table] = picked;
  }
  return inserted;
}

/** Drops every table, the migrations record included. Deferred foreign keys let them go in any order. */
async function wipe() {
  const { results } = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
  const drops = results
    .map((r) => r.name)
    .filter((name) => !/^(sqlite_|_cf_)/.test(name))
    .map((name) => db.prepare(`DROP TABLE "${name}"`));
  if (drops.length) await db.batch([db.prepare('PRAGMA defer_foreign_keys = on'), ...drops]);
  expect(await tables()).toEqual([]);
}

beforeEach(wipe);

describe('migration files', () => {
  it('are numbered 0001, 0002, ... without gaps or duplicates', () => {
    expect(ALL.length).toBeGreaterThan(0);
    ALL.forEach((migration, i) => {
      expect(migration.name).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
      expect(Number(migration.name.slice(0, 4)), migration.name).toBe(i + 1);
      expect(migration.queries.length, `${migration.name} has statements`).toBeGreaterThan(0);
    });
  });
});

describe('a new database', () => {
  it('gets the schema the Worker uses', async () => {
    await migrate();
    const s = (await schema()) as Record<string, { columns: { name: string }[]; foreignKeys: unknown[]; indexes: { name: string }[] }>;
    const names = (table: string) => s[table].columns.map((c) => c.name);

    expect(names('users')).toEqual([
      'id',
      'username',
      'kdf_salt',
      'kdf_iterations',
      'auth_verifier',
      'key_bundle_iv',
      'key_bundle_ciphertext',
      'sign_public_key',
      'created_at',
      'updated_at',
    ]);
    expect(names('sessions')).toEqual(['token_hash', 'user_id', 'created_at', 'expires_at']);
    expect(names('vault_entries')).toEqual([
      'user_id',
      'seq',
      'kind',
      'prev_hash',
      'hash',
      'iv',
      'ciphertext',
      'sig',
      'size',
      'created_at',
    ]);
    expect(names('rate_limits')).toEqual(['key', 'window_start', 'count']);
    expect(names('mensa_feeds')).toEqual(['mensa', 'payload', 'fetched_at', 'attempted_at']);

    // Deleting an account relies on these, and the vault queries on the indexes.
    expect(s.sessions.foreignKeys).toEqual([{ parent: 'users', from: 'user_id', to: 'id', on_delete: 'CASCADE' }]);
    expect(s.vault_entries.foreignKeys).toEqual([{ parent: 'users', from: 'user_id', to: 'id', on_delete: 'CASCADE' }]);
    expect(s.sessions.indexes.map((i) => i.name)).toEqual(['sessions_user']);
    expect(s.vault_entries.indexes.map((i) => i.name)).toEqual(['vault_entries_kind']);
  });

  it('records every migration once, and applying them again changes nothing', async () => {
    await migrate();
    const before = await schema();
    await migrate();
    expect(await schema()).toEqual(before);
    const { results } = await db.prepare('SELECT name FROM d1_migrations ORDER BY id').all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(ALL.map((m) => m.name));
  });

  it('enforces the constraints the app depends on', async () => {
    await migrate();
    await seed();
    const insertEntry = (patch: Row) => {
      const row = { ...SEED.vault_entries, ...patch };
      return db
        .prepare(`INSERT INTO vault_entries (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`)
        .bind(...Object.values(row))
        .run();
    };
    // Two devices appending the same seq: the Worker turns this error into a 409.
    await expect(insertEntry({})).rejects.toThrow(/UNIQUE/);
    await expect(insertEntry({ seq: 2, kind: 'full' })).rejects.toThrow(/CHECK/);
    await expect(insertEntry({ seq: 2, user_id: 'nobody' })).rejects.toThrow(/FOREIGN KEY/);
    await expect(
      db.prepare("INSERT INTO users (id, username, kdf_salt, kdf_iterations, auth_verifier, key_bundle_iv, key_bundle_ciphertext, sign_public_key, created_at, updated_at) VALUES ('user-2', 'ada', 's', 1, 'v', 'i', 'c', 'p', 0, 0)").run()
    ).rejects.toThrow(/UNIQUE/);

    // Deleting a user takes its sessions and entries with it.
    await db.prepare("DELETE FROM users WHERE id = 'user-1'").run();
    expect(await rows('sessions')).toEqual([]);
    expect(await rows('vault_entries')).toEqual([]);
  });
});

describe('upgrading an existing database', () => {
  // Every schema version a live database could still be on, from the first.
  for (let version = 1; version < ALL.length; version++) {
    it(`from ${ALL[version - 1].name}, keeps every row and ends at the same schema`, async () => {
      await migrate();
      const expected = await schema();
      await wipe();

      await migrate(version);
      const inserted = await seed();
      await migrate();

      expect(await schema()).toEqual(expected);
      for (const [table, row] of Object.entries(inserted)) {
        const now = await rows(table);
        expect(now, `${table} after upgrading from ${ALL[version - 1].name}`).toContainEqual(expect.objectContaining(row));
      }
    });
  }

  it('0002 turns a full-vault row into revision 1 with its snapshot', async () => {
    await migrate(1);
    await db.prepare("INSERT INTO vaults (id, salt, iterations, iv, ciphertext, updated_at) VALUES ('v', 's', 600000, 'iv-1', 'ct-1', 5)").run();
    await migrate(2);
    expect(await rows('vaults')).toEqual([
      {
        id: 'v',
        salt: 's',
        iterations: 600000,
        iv: 'iv-1',
        ciphertext: 'ct-1',
        updated_at: 5,
        revision: 1,
        snapshot_iv: 'iv-1',
        snapshot_ciphertext: 'ct-1',
        snapshot_seq: 1,
      },
    ]);
  });

  it('0005 carries the cached HTWG menu over to mensa_feeds', async () => {
    await migrate(4);
    await db.prepare("INSERT INTO mensa_cache (id, payload, fetched_at, attempted_at) VALUES (1, '{\"days\":[1]}', 10, 20)").run();
    await migrate(5);
    expect(await rows('mensa_feeds')).toEqual([{ mensa: 'htwg', payload: '{"days":[1]}', fetched_at: 10, attempted_at: 20 }]);
    // The old table stays for Workers still running the previous code.
    expect(await rows('mensa_cache')).toHaveLength(1);
  });

  it('0005 starts with no menus when none was cached', async () => {
    await migrate(4);
    await migrate(5);
    expect(await rows('mensa_feeds')).toEqual([]);
  });
});

describe('the Worker on an upgraded database', () => {
  it('serves an account created before the newest migrations', async () => {
    const { default: worker } = await import('../../worker/index');
    const workerEnv = { ...env, DB: db };
    const send = (path: string, init: { body?: unknown; cookie?: string; method?: string } = {}) =>
      worker.fetch(
        new Request(`http://campus-desk.test${path}`, {
          method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
          headers: {
            'X-Requested-With': 'study-kanban',
            'CF-Connecting-IP': freshIp(),
            ...(init.cookie ? { Cookie: init.cookie } : {}),
          },
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
        }),
        workerEnv
      );

    // Accounts arrived with 0003: sign up and store the fixture's chain there.
    await migrate(3);
    const authKey = randomBase64(32);
    const signup = await send('/api/auth/signup', {
      body: {
        username: 'early-bird',
        inviteCode: INVITE,
        salt: randomBase64(16),
        iterations: fixture.iterations,
        authKey,
        keyBundle: fixture.keyBundle,
        signPublicKey: fixture.signPublicKey,
      },
    });
    expect(signup.status).toBe(200);
    const { userId } = (await signup.json()) as { userId: string };
    await db.batch([
      db.prepare('PRAGMA defer_foreign_keys = on'),
      db.prepare('UPDATE users SET id = ? WHERE id = ?').bind(fixture.userId, userId),
      db.prepare('UPDATE sessions SET user_id = ? WHERE user_id = ?').bind(fixture.userId, userId),
    ]);
    const cookie = signup.headers.get('Set-Cookie')!.split(';')[0];
    for (const { hash: _hash, createdAt: _createdAt, ...entry } of fixture.entries) {
      expect((await send('/api/vault', { method: 'PUT', body: entry, cookie })).status).toBe(200);
    }

    await migrate();

    const vault = await send('/api/vault?since=0', { cookie });
    expect(vault.status).toBe(200);
    const state = (await vault.json()) as { head: { seq: number; hash: string } };
    expect(state.head).toEqual({ seq: 2, hash: fixture.entries[1].hash });
    const login = await send('/api/auth/login', { body: { username: 'early-bird', authKey } });
    expect(login.status).toBe(200);
  });
});
