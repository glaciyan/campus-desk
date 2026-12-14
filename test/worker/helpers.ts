/**
 * A scripted client for the Worker: it calls the real `fetch` handler (the
 * same module wrangler deploys) and signs vault entries with the browser's
 * own crypto (src/lib/crypto.ts), so client and server are checked against
 * each other in the Workers runtime.
 */
import { env, exports } from 'cloudflare:workers';
import { expect } from 'vitest';
import { generateVaultKeys, sealEntry, wrapVaultKeys, type VaultKeys } from '../../src/lib/crypto';
import { GENESIS_HASH, toBase64, type ChainHead, type EntryKind } from '../../shared/protocol';

export const ORIGIN = 'http://campus-desk.test';
export const INVITE = 'test-invite';

export function randomBase64(bytes: number): string {
  const out = new Uint8Array(bytes);
  crypto.getRandomValues(out);
  return toBase64(out);
}

let ipCounter = 0;
/** A fresh client address, so the per-IP throttles of one test don't leak into the next. */
export const freshIp = () => `198.51.100.${++ipCounter}`;

interface CallOptions {
  method?: string;
  body?: unknown;
  /** Raw body text, instead of JSON-encoding `body`. */
  rawBody?: string;
  cookie?: string | null;
  ip?: string;
  /** Leave out the CSRF header. */
  noCsrf?: boolean;
  origin?: string;
  headers?: Record<string, string>;
}

/** One request through the Worker's fetch handler. */
export async function call(path: string, options: CallOptions = {}): Promise<Response> {
  const method = options.method ?? (options.body === undefined && options.rawBody === undefined ? 'GET' : 'POST');
  const headers = new Headers(options.headers);
  if (method !== 'GET' && !options.noCsrf) headers.set('X-Requested-With', 'study-kanban');
  if (options.cookie) headers.set('Cookie', options.cookie);
  headers.set('CF-Connecting-IP', options.ip ?? '203.0.113.1');
  let body: string | undefined = options.rawBody;
  if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers.set('Content-Type', 'application/json');
  }
  return exports.default.fetch(new Request(`${options.origin ?? ORIGIN}${path}`, { method, headers, body }));
}

export async function callJson<T = Record<string, unknown>>(
  path: string,
  options: CallOptions = {}
): Promise<{ status: number; body: T; res: Response }> {
  const res = await call(path, options);
  return { status: res.status, body: (await res.json()) as T, res };
}

/** `name=value` of a Set-Cookie header, ready to send back as a Cookie header. */
export function cookieFrom(res: Response): string {
  const header = res.headers.get('Set-Cookie');
  expect(header, 'response sets a cookie').toBeTruthy();
  return header!.split(';')[0];
}

export interface TestAccount {
  username: string;
  userId: string;
  authKey: string;
  keys: VaultKeys;
  cookie: string;
}

let accountCounter = 0;

/**
 * Signs up a new account the way the browser does, except that the auth key
 * is random rather than PBKDF2-derived (the Worker never sees the password).
 */
export async function signUp(overrides: { username?: string; ip?: string } = {}): Promise<TestAccount> {
  const username = overrides.username ?? `student${++accountCounter}`;
  const authKey = randomBase64(32);
  const keys = await generateVaultKeys();
  const kek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const { status, body, res } = await callJson<{ userId: string }>('/api/auth/signup', {
    ip: overrides.ip ?? freshIp(),
    body: {
      username,
      inviteCode: INVITE,
      salt: randomBase64(16),
      iterations: 600_000,
      authKey,
      keyBundle: await wrapVaultKeys(kek, keys),
      signPublicKey: keys.signPublicKey,
    },
  });
  expect(status, JSON.stringify(body)).toBe(200);
  return { username, userId: body.userId, authKey, keys, cookie: cookieFrom(res) };
}

/** Seals, signs and pushes the next entry of `account`'s chain. */
export async function push(
  account: TestAccount,
  head: ChainHead,
  kind: EntryKind,
  payload: unknown
): Promise<{ status: number; body: Record<string, unknown>; sentHash: string }> {
  const entry = await sealEntry(account.keys, account.userId, head.seq + 1, kind, head.hash, payload);
  const { hash, ...signed } = entry;
  const { status, body } = await callJson('/api/vault', { method: 'PUT', body: signed, cookie: account.cookie });
  return { status, body, sentHash: hash };
}

export const EMPTY: ChainHead = { seq: 0, hash: GENESIS_HASH };

export { env };
