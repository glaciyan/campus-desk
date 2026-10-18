import type { ChainHead, Sealed, SignedEntry, VaultEntry } from '../../shared/protocol';
import type { MensaId, MensaMenu } from '../../shared/mensa';
import type { LocalAccount } from './vault';
import { syncDebug } from './debug';

/**
 * HTTP client for the Worker API (same origin; `pnpm dev` proxies /api to
 * wrangler). The session lives in an HttpOnly cookie; every request carries
 * the custom header the Worker requires against CSRF.
 */

/** Builds with VITE_LOCAL_ONLY=true never talk to a server. */
export function isRemoteConfigured(): boolean {
  return import.meta.env.VITE_LOCAL_ONLY !== 'true';
}

/** The server could not be reached at all. */
export class OfflineError extends Error {
  constructor() {
    super('Server unreachable');
    this.name = 'OfflineError';
  }
}

/** The session cookie is missing or expired; the user must sign in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Session expired');
    this.name = 'SessionExpiredError';
  }
}

/**
 * The server chain moved past the head this write was based on. `remote` is
 * what we missed since that head (the GET /api/vault body), when the server
 * sent it along; still unverified.
 */
export class SyncConflictError extends Error {
  constructor(
    public head: ChainHead,
    public remote?: RemoteState
  ) {
    super('Vault was modified elsewhere');
    this.name = 'SyncConflictError';
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public retryAfter?: number
  ) {
    super(`API ${status} ${code}`);
    this.name = 'ApiError';
  }
}

async function api<T>(
  method: string,
  path: string,
  body?: unknown,
  options: { keepalive?: boolean } = {}
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      keepalive: options.keepalive,
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'study-kanban',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    syncDebug(`${method} ${path} -> offline`);
    throw new OfflineError();
  }
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  syncDebug(`${method} ${path} -> ${res.status}`);
  if (res.ok) return payload as T;
  const code = typeof payload.error === 'string' ? payload.error : 'unknown';
  if (res.status === 401) throw new SessionExpiredError();
  if (res.status === 409 && code === 'conflict') {
    const remote = Array.isArray(payload.deltas) ? (payload as unknown as RemoteState) : undefined;
    throw new SyncConflictError(payload.head as ChainHead, remote);
  }
  // Responses that are not ours (e.g. a proxy error page) count as offline.
  if (res.status >= 500 && code === 'unknown') throw new OfflineError();
  throw new ApiError(res.status, code, payload.retryAfter as number | undefined);
}

// ---------- auth ----------

export function fetchKdfParams(username: string) {
  return api<{ salt: string; iterations: number }>('POST', '/auth/params', { username });
}

export function signup(body: {
  username: string;
  inviteCode: string;
  salt: string;
  iterations: number;
  authKey: string;
  keyBundle: Sealed;
  signPublicKey: string;
}) {
  return api<{ userId: string }>('POST', '/auth/signup', body);
}

export function login(username: string, authKey: string) {
  return api<LocalAccount>('POST', '/auth/login', { username, authKey });
}

/** Renews the session cookie and returns the share that opens device-held keys. */
export function resumeSession() {
  return api<{ share: string }>('POST', '/auth/resume', {});
}

export function logout() {
  return api<{ ok: true }>('POST', '/auth/logout', {});
}

export function changePassword(body: {
  authKey: string;
  newAuthKey: string;
  salt: string;
  iterations: number;
  keyBundle: Sealed;
}) {
  return api<LocalAccount>('POST', '/auth/password', body);
}

export function deleteAccount(authKey: string) {
  return api<{ ok: true }>('POST', '/auth/delete', { authKey });
}

// ---------- vault ----------

export interface RemoteState {
  head: ChainHead;
  latestSnapshot: { seq: number; createdAt: number };
  /** Present only when `since` is behind the latest snapshot. */
  snapshot: VaultEntry | null;
  deltas: VaultEntry[];
}

/** Everything after `since`, or null when the account has no data yet. */
export async function fetchRemoteState(since: number): Promise<RemoteState | null> {
  try {
    return await api<RemoteState>('GET', `/vault?since=${since}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function pushEntry(entry: SignedEntry, keepalive = false): Promise<ChainHead> {
  syncDebug(`PUT ${entry.kind} seq=${entry.seq} (${entry.ciphertext.length}b ciphertext)`);
  return (await api<{ head: ChainHead }>('PUT', '/vault', entry, { keepalive })).head;
}

interface HistoryItem {
  seq: number;
  kind: 'delta' | 'snapshot';
  size: number;
  createdAt: number;
  entry: VaultEntry | null;
}

export function fetchHistory(before?: number) {
  const query = before === undefined ? '' : `?before=${before}`;
  return api<{ entries: HistoryItem[]; oldestSeq: number | null }>('GET', `/vault/history${query}`);
}

export function fetchStateAt(seq: number) {
  return api<{ snapshot: VaultEntry; deltas: VaultEntry[] }>('GET', `/vault/at?seq=${seq}`);
}

// ---------- campus ----------

/** The worker's cached copy of one canteen's menu. */
export function fetchMensa(mensa: MensaId) {
  return api<MensaMenu>('GET', `/mensa?mensa=${mensa}`);
}
