/**
 * Study Kanban vault API.
 *
 * Stores an end-to-end encrypted vault in D1. The server only ever sees
 * ciphertext; encryption happens entirely in the browser. Instead of one
 * full-vault blob, the server keeps the latest encrypted snapshot plus an
 * append-only log of individually encrypted deltas. It can never merge or
 * inspect them — clients pull deltas since their revision and apply them
 * locally.
 *
 * Routes:
 *   GET  /vault?since=N -> { revision, snapshotSeq, salt, iterations,
 *                            snapshot: {seq, iv, ciphertext} | null,
 *                            deltas: [{seq, iv, ciphertext}] } | 404
 *        Returns the snapshot only when the client is behind it, plus every
 *        delta with seq > N.
 *   PUT  /vault body { kind: 'delta' | 'snapshot', iv, ciphertext,
 *                      salt?, iterations? },
 *        headers X-Auth-Token, X-Vault-Revision -> { revision } | 409
 *        A delta appends to the log; a snapshot replaces it (compaction /
 *        password change) and clears all older deltas.
 *   GET  /health -> { ok: true }
 *
 * Optimistic concurrency: clients send the revision their write is based on;
 * a mismatch returns 409 with the server's current revision.
 */

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

interface Env {
  DB: D1Database;
  WRITE_TOKEN?: string;
}

interface VaultRow {
  salt: string;
  iterations: number;
  revision: number;
  snapshot_iv: string | null;
  snapshot_ciphertext: string | null;
  snapshot_seq: number | null;
}

interface DeltaRow {
  seq: number;
  iv: string;
  ciphertext: string;
}

const VAULT_ID = 'default';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Auth-Token, X-Vault-Revision',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

async function getVault(request: Request, env: Env): Promise<Response> {
  const since = Number(new URL(request.url).searchParams.get('since') ?? '0');
  if (!Number.isFinite(since) || since < 0) {
    return json({ error: 'invalid_since' }, 400);
  }

  const row = await env.DB.prepare(
    `SELECT salt, iterations, revision, snapshot_iv, snapshot_ciphertext, snapshot_seq
     FROM vaults WHERE id = ?`
  )
    .bind(VAULT_ID)
    .first<VaultRow>();
  if (!row) return json({ error: 'not_found' }, 404);

  const deltas = await env.DB.prepare(
    'SELECT seq, iv, ciphertext FROM vault_deltas WHERE seq > ? ORDER BY seq'
  )
    .bind(since)
    .all<DeltaRow>();

  return json({
    revision: row.revision,
    snapshotSeq: row.snapshot_seq ?? 0,
    salt: row.salt,
    iterations: row.iterations,
    snapshot:
      row.snapshot_seq !== null && row.snapshot_seq > since && row.snapshot_iv !== null
        ? {
            seq: row.snapshot_seq,
            iv: row.snapshot_iv,
            ciphertext: row.snapshot_ciphertext ?? '',
          }
        : null,
    deltas: deltas.results ?? [],
  });
}

async function putVault(request: Request, env: Env): Promise<Response> {
  if (!env.WRITE_TOKEN) return json({ error: 'server_misconfigured' }, 500);
  if (request.headers.get('x-auth-token') !== env.WRITE_TOKEN) {
    return json({ error: 'unauthorized' }, 401);
  }

  const base = Number(request.headers.get('x-vault-revision'));
  if (!Number.isFinite(base) || base < 0) {
    return json({ error: 'version_required' }, 400);
  }

  let body: {
    kind?: unknown;
    iv?: unknown;
    ciphertext?: unknown;
    salt?: unknown;
    iterations?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const kind = body.kind;
  if (kind !== 'delta' && kind !== 'snapshot') {
    return json({ error: 'invalid_kind' }, 400);
  }
  if (
    typeof body.iv !== 'string' ||
    typeof body.ciphertext !== 'string' ||
    !body.iv ||
    !body.ciphertext
  ) {
    return json({ error: 'invalid_payload' }, 400);
  }
  if (kind === 'snapshot' && (typeof body.salt !== 'string' || !body.salt)) {
    return json({ error: 'invalid_payload' }, 400);
  }
  const iterations =
    kind === 'snapshot' && typeof body.iterations === 'number' ? body.iterations : null;
  if (kind === 'snapshot' && (!Number.isFinite(iterations) || (iterations ?? 0) <= 0)) {
    return json({ error: 'invalid_payload' }, 400);
  }

  const existing = await env.DB.prepare('SELECT revision FROM vaults WHERE id = ?')
    .bind(VAULT_ID)
    .first<{ revision: number }>();

  if (!existing) {
    if (base !== 0) return json({ error: 'conflict', revision: 0 }, 409);
    // The first write must establish a base state a delta could apply to.
    if (kind !== 'snapshot') return json({ error: 'snapshot_required' }, 400);
    await env.DB.prepare(
      `INSERT INTO vaults
         (id, salt, iterations, iv, ciphertext, updated_at,
          revision, snapshot_iv, snapshot_ciphertext, snapshot_seq)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 1)`
    )
      .bind(
        VAULT_ID,
        body.salt,
        iterations,
        body.iv,
        body.ciphertext,
        Date.now(),
        body.iv,
        body.ciphertext
      )
      .run();
    return json({ revision: 1 });
  }

  if (existing.revision !== base) {
    return json({ error: 'conflict', revision: existing.revision }, 409);
  }

  const revision = existing.revision + 1;
  const now = Date.now();

  if (kind === 'delta') {
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO vault_deltas (seq, iv, ciphertext, created_at) VALUES (?, ?, ?, ?)'
      ).bind(revision, body.iv, body.ciphertext, now),
      env.DB.prepare('UPDATE vaults SET revision = ?, updated_at = ? WHERE id = ?').bind(
        revision,
        now,
        VAULT_ID
      ),
    ]);
  } else {
    // A snapshot supersedes the whole log: nothing older is reachable anymore.
    await env.DB.batch([
      env.DB.prepare('DELETE FROM vault_deltas'),
      env.DB.prepare(
        `UPDATE vaults SET
           salt = ?, iterations = ?, iv = ?, ciphertext = ?,
           updated_at = ?, revision = ?,
           snapshot_iv = ?, snapshot_ciphertext = ?, snapshot_seq = ?
         WHERE id = ?`
      ).bind(
        body.salt,
        iterations,
        body.iv,
        body.ciphertext,
        now,
        revision,
        body.iv,
        body.ciphertext,
        revision,
        VAULT_ID
      ),
    ]);
  }

  return json({ revision });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }
    const { pathname } = new URL(request.url);
    if (pathname === '/health') return json({ ok: true });
    if (pathname !== '/vault') return json({ error: 'not_found' }, 404);
    if (request.method === 'GET') return getVault(request, env);
    if (request.method === 'PUT') return putVault(request, env);
    return json({ error: 'method_not_allowed' }, 405);
  },
};
