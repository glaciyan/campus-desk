/**
 * Per-account vault: an append-only, signed hash chain of encrypted entries
 * (see shared/protocol.ts). The server cannot read or forge entries; it
 * checks each write's Ed25519 signature and chain position before storing it,
 * so a stolen session cookie alone cannot write, and garbage, replayed or
 * reordered entries are rejected at the door.
 *
 * Snapshots do not erase history: older entries stay restorable for
 * RETENTION_MS (and at least the last KEEP_SNAPSHOTS snapshots), within a
 * per-account storage quota.
 */
import {
  entryHash,
  entryMessage,
  fromBase64,
  GENESIS_HASH,
  isBase64Bytes,
  isBase64Text,
  LIMITS,
  type ChainHead,
  type EntryKind,
  type SignedEntry,
  type VaultEntry,
} from '../shared/protocol';
import { batchedSession, requireUser, SESSION_USER_SQL } from './auth';
import { ENTRY_BODY, HttpError, json, readJson, type D1Result, type Env } from './http';
import { enforceBatched, hitForSession } from './ratelimit';

const DAY = 24 * 60 * 60 * 1000;
const RETENTION_MS = 30 * DAY;
const KEEP_SNAPSHOTS = 10;
const QUOTA_CHARS = 20_000_000;
const MAX_ENTRIES = 20_000;
/** History responses inline ciphertext only for entries up to this size. */
const HISTORY_INLINE_CHARS = 256 * 1024;
const WRITE_LIMIT = { limit: 300, windowMs: 5 * 60 * 1000 };

interface EntryRow {
  seq: number;
  kind: EntryKind;
  prev_hash: string;
  hash: string;
  iv: string;
  ciphertext: string | null;
  sig: string;
  size: number;
  created_at: number;
}

const ENTRY_COLUMNS = 'seq, kind, prev_hash, hash, iv, ciphertext, sig, size, created_at';

function toEntry(row: EntryRow): VaultEntry {
  return {
    seq: row.seq,
    kind: row.kind,
    prevHash: row.prev_hash,
    hash: row.hash,
    iv: row.iv,
    ciphertext: row.ciphertext ?? '',
    sig: row.sig,
    createdAt: row.created_at,
  };
}

type BatchedSession = { hash: string; now: number };

function firstRow<T>(result: D1Result): T | null {
  return (result.results?.[0] as T | undefined) ?? null;
}

/** The chain head of a batched session's user (see `batchedSession`). */
function headStatement(env: Env, session: BatchedSession) {
  return env.DB.prepare(
    `SELECT seq, hash FROM vault_entries WHERE user_id = ${SESSION_USER_SQL} ORDER BY seq DESC LIMIT 1`
  ).bind(session.hash, session.now);
}

/**
 * What GET /api/vault?since=N returns, as statements for one batch: the
 * head, the latest snapshot (its ciphertext only when `since` is behind it)
 * and every entry after max(since, latest snapshot). Read with `stateBody`.
 */
function stateStatements(env: Env, session: BatchedSession, since: number) {
  return [
    headStatement(env, session),
    env.DB.prepare(
      `SELECT seq, kind, prev_hash, hash, iv, sig, size, created_at,
         CASE WHEN seq > ?3 THEN ciphertext END AS ciphertext
       FROM vault_entries WHERE user_id = ${SESSION_USER_SQL} AND kind = 'snapshot'
       ORDER BY seq DESC LIMIT 1`
    ).bind(session.hash, session.now, since),
    env.DB.prepare(
      `SELECT ${ENTRY_COLUMNS} FROM vault_entries
       WHERE user_id = ${SESSION_USER_SQL} AND seq > MAX(?3, COALESCE(
         (SELECT MAX(seq) FROM vault_entries WHERE user_id = ${SESSION_USER_SQL} AND kind = 'snapshot'), 0))
       ORDER BY seq`
    ).bind(session.hash, session.now, since),
  ];
}

/** The GET /api/vault body from `stateStatements` results; null for an empty vault. */
function stateBody([headResult, snapshotResult, deltasResult]: D1Result[]) {
  const head = firstRow<ChainHead>(headResult);
  const snapshot = firstRow<EntryRow>(snapshotResult);
  if (!head || !snapshot) return null;
  return {
    head,
    latestSnapshot: { seq: snapshot.seq, createdAt: snapshot.created_at },
    snapshot: snapshot.ciphertext === null ? null : toEntry(snapshot),
    deltas: ((deltasResult.results ?? []) as EntryRow[]).map(toEntry),
  };
}

/**
 * 409 for a write that does not extend the head. It carries what the client
 * missed after its head `since` (the GET /api/vault body) so the client can
 * merge without asking again; just `{ head }` when the vault is empty.
 */
async function conflict(env: Env, session: BatchedSession, since: number): Promise<HttpError> {
  const body = stateBody(await env.DB.batch(stateStatements(env, session, since)));
  return new HttpError(409, 'conflict', body ?? { head: { seq: 0, hash: GENESIS_HASH } });
}

async function latestSnapshot(env: Env, userId: string, atOrBefore = Number.MAX_SAFE_INTEGER) {
  return env.DB.prepare(
    `SELECT ${ENTRY_COLUMNS} FROM vault_entries
     WHERE user_id = ? AND kind = 'snapshot' AND seq <= ?
     ORDER BY seq DESC LIMIT 1`
  )
    .bind(userId, atOrBefore)
    .first<EntryRow>();
}

async function deltasBetween(env: Env, userId: string, after: number, upTo: number) {
  const { results } = await env.DB.prepare(
    `SELECT ${ENTRY_COLUMNS} FROM vault_entries
     WHERE user_id = ? AND seq > ? AND seq <= ? ORDER BY seq`
  )
    .bind(userId, after, upTo)
    .all<EntryRow>();
  return results ?? [];
}

/**
 * GET /api/vault?since=N
 * -> { head, latestSnapshot: {seq, createdAt}, snapshot: Entry | null, deltas: Entry[] } | 404
 * The snapshot is included only when the client is behind it. Authenticates
 * and reads in one D1 round trip; an unchanged vault returns no entries.
 */
export async function getVault(request: Request, env: Env): Promise<Response> {
  const session = await batchedSession(request, env);
  const since = Number(new URL(request.url).searchParams.get('since') ?? '0');
  if (!Number.isInteger(since) || since < 0) throw new HttpError(400, 'invalid_since');

  const [auth, ...state] = await env.DB.batch([
    session.statement,
    ...stateStatements(env, session, since),
  ]);
  await session.user(auth);
  const body = stateBody(state);
  if (!body) throw new HttpError(404, 'not_found');
  return json(body);
}

function readEntry(body: Record<string, unknown>): SignedEntry {
  const { seq, kind, prevHash, iv, ciphertext, sig } = body;
  if (
    typeof seq !== 'number' ||
    !Number.isInteger(seq) ||
    seq < 1 ||
    (kind !== 'delta' && kind !== 'snapshot') ||
    typeof prevHash !== 'string' ||
    (prevHash !== GENESIS_HASH && !isBase64Bytes(prevHash, 32)) ||
    !isBase64Bytes(iv, 12) ||
    !isBase64Text(ciphertext, LIMITS.maxCiphertextChars) ||
    !isBase64Bytes(sig, 64)
  ) {
    throw new HttpError(400, 'invalid_payload');
  }
  return { seq, kind, prevHash, iv, ciphertext, sig };
}

/**
 * PUT /api/vault body SignedEntry -> { head } | 409 { head, ...GET body }
 * The entry must extend the current head and carry a valid signature. The
 * session, rate limit, head and quota are read in one D1 round trip.
 */
export async function putVault(request: Request, env: Env): Promise<Response> {
  const session = await batchedSession(request, env);
  const [auth, limit, headResult, usageResult] = await env.DB.batch([
    session.statement,
    hitForSession(env, session, 'write:', WRITE_LIMIT.windowMs),
    headStatement(env, session),
    env.DB.prepare(
      `SELECT COALESCE(SUM(size), 0) AS total, COUNT(*) AS n FROM vault_entries
       WHERE user_id = ${SESSION_USER_SQL}`
    ).bind(session.hash, session.now),
  ]);
  const user = await session.user(auth);
  await enforceBatched(env, limit, WRITE_LIMIT.limit, WRITE_LIMIT.windowMs);
  const entry = readEntry(await readJson(request, ENTRY_BODY));

  const head = firstRow<ChainHead>(headResult);
  const expected: ChainHead = head ?? { seq: 0, hash: GENESIS_HASH };
  if (entry.seq !== expected.seq + 1 || entry.prevHash !== expected.hash) {
    throw await conflict(env, session, entry.seq - 1);
  }
  // A chain starts from a full state that later deltas apply to.
  if (!head && entry.kind !== 'snapshot') throw new HttpError(400, 'snapshot_required');

  const publicKey = await crypto.subtle.importKey(
    'raw',
    fromBase64(user.signPublicKey),
    { name: 'Ed25519' },
    false,
    ['verify']
  );
  const valid = await crypto.subtle.verify(
    { name: 'Ed25519' },
    publicKey,
    fromBase64(entry.sig),
    entryMessage(user.id, entry)
  );
  if (!valid) throw new HttpError(400, 'bad_signature');

  const size = entry.ciphertext.length;
  await makeRoom(env, user.id, firstRow<Usage>(usageResult), size);

  const hash = await entryHash(user.id, entry);
  try {
    await env.DB.prepare(
      `INSERT INTO vault_entries
         (user_id, seq, kind, prev_hash, hash, iv, ciphertext, sig, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(user.id, entry.seq, entry.kind, entry.prevHash, hash, entry.iv, entry.ciphertext, entry.sig, size, Date.now())
      .run();
  } catch (err) {
    // Another device appended the same seq first.
    if (String(err).includes('UNIQUE')) throw await conflict(env, session, entry.seq - 1);
    throw err;
  }
  if (entry.kind === 'snapshot') await prune(env, user.id, 0);
  return json({ head: { seq: entry.seq, hash } });
}

interface Usage {
  total: number;
  n: number;
}

/** Prunes history if the incoming entry would exceed the quota; 413 if it still would. */
async function makeRoom(env: Env, userId: string, usage: Usage | null, incoming: number) {
  if (!usage || (usage.total + incoming <= QUOTA_CHARS && usage.n + 1 <= MAX_ENTRIES)) return;
  if (!(await prune(env, userId, incoming))) throw new HttpError(413, 'quota_exceeded');
}

/**
 * Drops history older than the oldest snapshot worth keeping: the newest
 * KEEP_SNAPSHOTS snapshots plus every snapshot younger than RETENTION_MS,
 * narrowed further while the account is over quota. Never drops the latest
 * snapshot or anything after it. Returns whether the quota now fits
 * `incoming` more characters.
 */
async function prune(env: Env, userId: string, incoming: number): Promise<boolean> {
  const { results } = await env.DB.prepare(
    'SELECT seq, kind, size, created_at FROM vault_entries WHERE user_id = ? ORDER BY seq'
  )
    .bind(userId)
    .all<{ seq: number; kind: EntryKind; size: number; created_at: number }>();
  const rows = results ?? [];
  const snapshots = rows.filter((row) => row.kind === 'snapshot').reverse(); // newest first
  if (snapshots.length === 0) return false;

  const cutoffNow = Date.now() - RETENTION_MS;
  let keep = 0;
  snapshots.forEach((snap, i) => {
    if (i < KEEP_SNAPSHOTS || snap.created_at >= cutoffNow) keep = i;
  });
  const usageFrom = (seq: number) => {
    let total = incoming;
    let count = incoming > 0 ? 1 : 0;
    for (const row of rows) {
      if (row.seq >= seq) {
        total += row.size;
        count++;
      }
    }
    return { total, count };
  };
  let usage = usageFrom(snapshots[keep].seq);
  while (keep > 0 && (usage.total > QUOTA_CHARS || usage.count > MAX_ENTRIES)) {
    keep--;
    usage = usageFrom(snapshots[keep].seq);
  }
  const cutoff = snapshots[keep].seq;
  if (rows[0].seq < cutoff) {
    await env.DB.prepare('DELETE FROM vault_entries WHERE user_id = ? AND seq < ?')
      .bind(userId, cutoff)
      .run();
  }
  return usage.total <= QUOTA_CHARS && usage.count <= MAX_ENTRIES;
}

/**
 * GET /api/vault/history?before=N&limit=50
 * -> { entries: [{ seq, kind, size, createdAt, entry: Entry | null }], oldestSeq }
 * Newest first; `entry` carries the ciphertext for small entries so the
 * client can describe them.
 */
export async function getHistory(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  const params = new URL(request.url).searchParams;
  const before = Number(params.get('before') ?? Number.MAX_SAFE_INTEGER);
  const limit = Math.min(100, Math.max(1, Number(params.get('limit') ?? '50') || 50));
  if (!Number.isFinite(before)) throw new HttpError(400, 'invalid_before');

  const { results } = await env.DB.prepare(
    `SELECT seq, kind, prev_hash, hash, iv, sig, size, created_at,
       CASE WHEN size <= ? THEN ciphertext ELSE NULL END AS ciphertext
     FROM vault_entries WHERE user_id = ? AND seq < ?
     ORDER BY seq DESC LIMIT ?`
  )
    .bind(HISTORY_INLINE_CHARS, user.id, before, limit)
    .all<EntryRow>();
  const oldest = await env.DB.prepare(
    'SELECT MIN(seq) AS seq FROM vault_entries WHERE user_id = ?'
  )
    .bind(user.id)
    .first<{ seq: number | null }>();
  return json({
    entries: (results ?? []).map((row) => ({
      seq: row.seq,
      kind: row.kind,
      size: row.size,
      createdAt: row.created_at,
      entry: row.ciphertext === null ? null : toEntry(row),
    })),
    oldestSeq: oldest?.seq ?? null,
  });
}

/**
 * GET /api/vault/at?seq=N -> { snapshot: Entry, deltas: Entry[] }
 * Everything needed to rebuild the state right after entry N.
 */
export async function getVaultAt(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  const seq = Number(new URL(request.url).searchParams.get('seq'));
  if (!Number.isInteger(seq) || seq < 1) throw new HttpError(400, 'invalid_seq');
  const snapshot = await latestSnapshot(env, user.id, seq);
  if (!snapshot) throw new HttpError(404, 'not_retained');
  const deltas = await deltasBetween(env, user.id, snapshot.seq, seq);
  if ((deltas.at(-1)?.seq ?? snapshot.seq) !== seq) throw new HttpError(404, 'not_found');
  return json({ snapshot: toEntry(snapshot), deltas: deltas.map(toEntry) });
}
