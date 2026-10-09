/**
 * Study Kanban vault API.
 *
 * Stores a single end-to-end encrypted vault blob in D1. The server only ever
 * sees ciphertext; encryption happens entirely in the browser.
 *
 * Routes:
 *   GET  /vault  -> { vault, updatedAt } | 404
 *   PUT  /vault  body { vault }, headers X-Auth-Token, X-Vault-Version -> { updatedAt } | 409
 *   GET  /health -> { ok: true }
 *
 * Optimistic concurrency: clients send the updatedAt their write is based on;
 * a mismatch returns 409 with the server's current updatedAt.
 */

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB: D1Database;
  WRITE_TOKEN?: string;
}

interface VaultRow {
  salt: string;
  iterations: number;
  iv: string;
  ciphertext: string;
  updated_at: number;
}

const VAULT_ID = 'default';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Auth-Token, X-Vault-Version',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

async function getVault(env: Env): Promise<Response> {
  const row = await env.DB.prepare(
    'SELECT salt, iterations, iv, ciphertext, updated_at FROM vaults WHERE id = ?'
  )
    .bind(VAULT_ID)
    .first<VaultRow>();
  if (!row) return json({ error: 'not_found' }, 404);
  return json({
    vault: {
      version: 1,
      kdf: 'PBKDF2-SHA256',
      salt: row.salt,
      iterations: row.iterations,
      iv: row.iv,
      ciphertext: row.ciphertext,
    },
    updatedAt: row.updated_at,
  });
}

async function putVault(request: Request, env: Env): Promise<Response> {
  if (!env.WRITE_TOKEN) return json({ error: 'server_misconfigured' }, 500);
  if (request.headers.get('x-auth-token') !== env.WRITE_TOKEN) {
    return json({ error: 'unauthorized' }, 401);
  }

  const version = Number(request.headers.get('x-vault-version'));
  if (!Number.isFinite(version) || version < 0) {
    return json({ error: 'version_required' }, 400);
  }

  let body: { vault?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  const vault = body?.vault;
  if (
    !vault ||
    typeof vault.salt !== 'string' ||
    typeof vault.iv !== 'string' ||
    typeof vault.ciphertext !== 'string' ||
    typeof vault.iterations !== 'number' ||
    !Number.isFinite(vault.iterations)
  ) {
    return json({ error: 'invalid_vault' }, 400);
  }

  const existing = await env.DB.prepare('SELECT updated_at FROM vaults WHERE id = ?')
    .bind(VAULT_ID)
    .first<{ updated_at: number }>();
  if (existing) {
    if (existing.updated_at !== version) {
      return json({ error: 'conflict', updatedAt: existing.updated_at }, 409);
    }
  } else if (version !== 0) {
    // Client expected an existing vault, but there is none.
    return json({ error: 'conflict', updatedAt: 0 }, 409);
  }

  const updatedAt = Date.now();
  await env.DB.prepare(
    `INSERT INTO vaults (id, salt, iterations, iv, ciphertext, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       salt = excluded.salt,
       iterations = excluded.iterations,
       iv = excluded.iv,
       ciphertext = excluded.ciphertext,
       updated_at = excluded.updated_at`
  )
    .bind(VAULT_ID, vault.salt, vault.iterations, vault.iv, vault.ciphertext, updatedAt)
    .run();

  return json({ updatedAt });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }
    const { pathname } = new URL(request.url);
    if (pathname === '/health') return json({ ok: true });
    if (pathname !== '/vault') return json({ error: 'not_found' }, 404);
    if (request.method === 'GET') return getVault(env);
    if (request.method === 'PUT') return putVault(request, env);
    return json({ error: 'method_not_allowed' }, 405);
  },
};
