import type { EncryptedDelta, EncryptedVault } from './crypto';
import { syncDebug } from './debug';

// Empty URL means same origin (frontend served by the worker itself).
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const API_TOKEN = import.meta.env.VITE_API_TOKEN;

/** Sync is only enabled when a token is configured. */
export function isRemoteConfigured(): boolean {
  return Boolean(API_TOKEN);
}

/** The server has moved past the revision this write was based on. */
export class SyncConflictError extends Error {
  constructor(public serverRevision: number) {
    super('Vault was modified elsewhere');
    this.name = 'SyncConflictError';
  }
}

/** The server has no vault row; a delta cannot apply to anything. */
export class SnapshotRequiredError extends Error {
  constructor() {
    super('The server has no base state; push a snapshot');
    this.name = 'SnapshotRequiredError';
  }
}

export interface RemoteSnapshot {
  seq: number;
  iv: string;
  ciphertext: string;
}

export interface RemoteDelta extends EncryptedDelta {
  seq: number;
}

export interface RemoteState {
  /** Latest server revision (snapshot + all deltas applied). */
  revision: number;
  /** Revision of the stored snapshot, for the client's compaction heuristic. */
  snapshotSeq: number;
  /** Current KDF params (a snapshot may have re-keyed the vault). */
  salt: string;
  iterations: number;
  /** Present only when `since` is behind the snapshot. */
  snapshot: RemoteSnapshot | null;
  deltas: RemoteDelta[];
}

/** Builds a full vault blob out of a remote snapshot (e.g. to stash locally). */
export function snapshotToVault(state: RemoteState, snapshot: RemoteSnapshot): EncryptedVault {
  return {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    salt: state.salt,
    iterations: state.iterations,
    iv: snapshot.iv,
    ciphertext: snapshot.ciphertext,
  };
}

/**
 * Fetches everything that changed since the given revision. Returns null when
 * the server has no vault yet.
 */
export async function fetchRemoteState(since: number): Promise<RemoteState | null> {
  syncDebug(`GET /vault?since=${since}`);
  const res = await fetch(`${API_URL}/vault?since=${since}`, {
    headers: { 'X-Auth-Token': API_TOKEN! },
  });
  if (res.status === 404) {
    syncDebug(`GET /vault?since=${since} -> 404 (no vault on the server)`);
    return null;
  }
  if (!res.ok) throw new Error(`GET /vault failed with ${res.status}`);
  const state = (await res.json()) as RemoteState;
  const deltaBytes = state.deltas.reduce((n, d) => n + d.ciphertext.length + d.iv.length, 0);
  const snapshotBytes = state.snapshot
    ? state.snapshot.ciphertext.length + state.snapshot.iv.length
    : 0;
  syncDebug(
    `GET /vault?since=${since} -> revision ${state.revision}, ` +
      `snapshot ${state.snapshot ? `seq ${state.snapshot.seq} (${snapshotBytes}b ciphertext)` : 'none'}, ` +
      `${state.deltas.length} deltas (${deltaBytes}b ciphertext)`
  );
  return state;
}

/**
 * Appends one encrypted delta. `baseRevision` is the server revision the
 * local state was synced at; a mismatch raises SyncConflictError.
 */
export async function pushRemoteDelta(
  delta: EncryptedDelta,
  baseRevision: number,
  keepalive = false
): Promise<number> {
  const body = JSON.stringify({
    kind: 'delta',
    iv: delta.iv,
    ciphertext: delta.ciphertext,
  });
  syncDebug(
    `PUT delta base=${baseRevision} wire=${body.length}b (ciphertext ${delta.ciphertext.length}b)`
  );
  const res = await fetch(`${API_URL}/vault`, {
    method: 'PUT',
    keepalive,
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Token': API_TOKEN!,
      'X-Vault-Revision': String(baseRevision),
    },
    body,
  });
  return handlePushResult(res, `PUT delta base=${baseRevision}`);
}

/** Replaces the snapshot and clears the delta log (compaction / re-key). */
export async function pushRemoteSnapshot(
  vault: EncryptedVault,
  baseRevision: number,
  keepalive = false
): Promise<number> {
  const body = JSON.stringify({
    kind: 'snapshot',
    salt: vault.salt,
    iterations: vault.iterations,
    iv: vault.iv,
    ciphertext: vault.ciphertext,
  });
  syncDebug(
    `PUT snapshot base=${baseRevision} wire=${body.length}b (ciphertext ${vault.ciphertext.length}b)`
  );
  const res = await fetch(`${API_URL}/vault`, {
    method: 'PUT',
    keepalive,
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Token': API_TOKEN!,
      'X-Vault-Revision': String(baseRevision),
    },
    body,
  });
  return handlePushResult(res, `PUT snapshot base=${baseRevision}`);
}

async function handlePushResult(res: Response, label: string): Promise<number> {
  if (res.status === 409) {
    const body = (await res.json()) as { revision?: number };
    syncDebug(`${label} -> 409 conflict (server revision ${body.revision ?? 0})`);
    throw new SyncConflictError(body.revision ?? 0);
  }
  if (res.status === 400) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    syncDebug(`${label} -> 400 (${body.error ?? 'bad_request'})`);
    if (body.error === 'snapshot_required') throw new SnapshotRequiredError();
    throw new Error(`PUT /vault failed with 400 (${body.error ?? 'bad_request'})`);
  }
  if (!res.ok) {
    syncDebug(`${label} -> ${res.status}`);
    throw new Error(`PUT /vault failed with ${res.status}`);
  }
  const body = (await res.json()) as { revision: number };
  syncDebug(`${label} -> revision ${body.revision}`);
  return body.revision;
}
