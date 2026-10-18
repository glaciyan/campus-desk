/**
 * Accounts and sessions.
 *
 * The browser derives two independent secrets from the password (see
 * src/lib/crypto.ts): an auth key, sent here at login, and a key-encryption
 * key that never leaves the browser. The server stores only
 * HMAC(SERVER_SECRET, authKey), so neither a database dump nor the auth key
 * itself can decrypt anything.
 */
import {
  isBase64Bytes,
  isBase64Text,
  isValidUsername,
  KDF_DEFAULT_ITERATIONS,
  KDF_MAX_ITERATIONS,
  KDF_MIN_ITERATIONS,
  LIMITS,
  normalizeUsername,
  fromBase64,
  toBase64,
  utf8,
} from '../shared/protocol';
import {
  clientIp,
  type D1Result,
  HttpError,
  json,
  readJson,
  safeEqual,
  SMALL_BODY,
  type Env,
} from './http';
import { enforce, hit, peek, tooMany } from './ratelimit';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
// A resumed session is extended at most once per this interval.
const SESSION_RENEW_AFTER_MS = 24 * 60 * MINUTE;

// Throttles. Every attempt costs the client a 600k-round PBKDF2, so these
// mostly stop scripted guessing and signup spam.
const IP_AUTH_LIMIT = { limit: 30, windowMs: 15 * MINUTE };
const USER_FAIL_LIMIT = { limit: 20, windowMs: 60 * MINUTE };
const IP_PARAMS_LIMIT = { limit: 120, windowMs: 15 * MINUTE };
const IP_SIGNUP_LIMIT = { limit: 5, windowMs: 60 * MINUTE };

interface AuthedUser {
  id: string;
  username: string;
  signPublicKey: string;
  sessionHash: string;
}

interface UserRow {
  id: string;
  username: string;
  kdf_salt: string;
  kdf_iterations: number;
  auth_verifier: string;
  key_bundle_iv: string;
  key_bundle_ciphertext: string;
  sign_public_key: string;
}

function secret(env: Env): string {
  if (!env.SERVER_SECRET || env.SERVER_SECRET.length < 32) {
    throw new HttpError(500, 'server_misconfigured');
  }
  return env.SERVER_SECRET;
}

async function hmac(env: Env, label: string, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    utf8(secret(env)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = new Uint8Array([...utf8(`${label}\n`), ...data]);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
}

async function authVerifier(env: Env, authKey: string): Promise<string> {
  return toBase64(await hmac(env, 'auth-verifier', fromBase64(authKey)));
}

/** Deterministic fake salt so unknown usernames look like real ones. */
async function decoySalt(env: Env, username: string): Promise<string> {
  return toBase64((await hmac(env, 'decoy-salt', utf8(username))).slice(0, 16));
}

// ---------- sessions ----------

function cookieName(request: Request): string {
  // __Host- requires Secure, which plain-http local dev cannot set.
  return new URL(request.url).protocol === 'https:' ? '__Host-sk_session' : 'sk_session';
}

function sessionCookie(request: Request, token: string, maxAgeSeconds: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

function readSessionToken(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const name = cookieName(request);
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=') || null;
  }
  return null;
}

async function sessionHash(env: Env, token: string): Promise<string> {
  return toBase64(await hmac(env, 'session', utf8(token)));
}

async function createSession(request: Request, env: Env, userId: string): Promise<string> {
  const now = Date.now();
  const tokenBytes = new Uint8Array(32);
  crypto.getRandomValues(tokenBytes);
  const token = toBase64(tokenBytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const statements = [
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(userId, now),
    env.DB.prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
    ).bind(await sessionHash(env, token), userId, now, now + SESSION_TTL_MS),
  ];
  // Rotate: the session this browser held before (if any) is retired.
  const previous = readSessionToken(request);
  if (previous) {
    statements.push(
      env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(
        await sessionHash(env, previous)
      )
    );
  }
  await env.DB.batch(statements);
  return sessionCookie(request, token, SESSION_TTL_MS / 1000);
}

/** Resolves the session cookie to its user, or throws 401. */
export async function requireUser(request: Request, env: Env): Promise<AuthedUser> {
  return (await requireSession(request, env)).user;
}

interface SessionRow {
  id: string;
  username: string;
  sign_public_key: string;
  expires_at: number;
}

const SESSION_ROW_SQL = `SELECT u.id, u.username, u.sign_public_key, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?1`;

/**
 * The session's user id as a scalar subquery, for statements that run in the
 * same D1 batch as `batchedSession().statement`. Bind ?1 = `hash` and
 * ?2 = `now`; it is NULL (so the statement matches no rows) unless the
 * session is valid at `now`.
 */
export const SESSION_USER_SQL =
  '(SELECT user_id FROM sessions WHERE token_hash = ?1 AND expires_at >= ?2)';

async function sessionRowUser(env: Env, hash: string, row: SessionRow | null, now: number) {
  if (!row || row.expires_at < now) {
    if (row) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
    throw new HttpError(401, 'unauthenticated');
  }
  const user: AuthedUser = {
    id: row.id,
    username: row.username,
    signPublicKey: row.sign_public_key,
    sessionHash: hash,
  };
  return user;
}

/**
 * Authentication that rides along in the caller's D1 batch, so a request
 * authenticates and reads its data in one round trip: put `statement` first,
 * scope the other statements with `SESSION_USER_SQL`, then pass the first
 * result to `user()`, which returns the user or throws 401.
 */
export async function batchedSession(request: Request, env: Env) {
  const { hash } = await readSession(request, env);
  const now = Date.now();
  return {
    hash,
    now,
    statement: env.DB.prepare(SESSION_ROW_SQL).bind(hash),
    user: (result: D1Result) =>
      sessionRowUser(env, hash, (result.results?.[0] as SessionRow | undefined) ?? null, now),
  };
}

/** The request's session cookie and its hash; 401 without one. */
async function readSession(request: Request, env: Env) {
  const token = readSessionToken(request);
  if (!token) throw new HttpError(401, 'unauthenticated');
  return { token, hash: await sessionHash(env, token) };
}

async function requireSession(request: Request, env: Env) {
  const { token, hash } = await readSession(request, env);
  const row = await env.DB.prepare(SESSION_ROW_SQL).bind(hash).first<SessionRow>();
  if (!row) throw new HttpError(401, 'unauthenticated');
  const user = await sessionRowUser(env, hash, row, Date.now());
  return { user, token, expiresAt: row.expires_at };
}

// ---------- validation ----------

function readUsername(value: unknown): string {
  const username = typeof value === 'string' ? normalizeUsername(value) : '';
  if (!isValidUsername(username)) throw new HttpError(400, 'invalid_username');
  return username;
}

function readAuthKey(value: unknown): string {
  if (!isBase64Bytes(value, 32)) throw new HttpError(400, 'invalid_payload');
  return value;
}

interface Credentials {
  salt: string;
  iterations: number;
  verifier: string;
  bundleIv: string;
  bundleCiphertext: string;
}

/** Validates the KDF params, auth key and key bundle of a signup/password change. */
async function readCredentials(
  env: Env,
  body: Record<string, unknown>,
  authKeyField: string
): Promise<Credentials> {
  const { salt, iterations, keyBundle } = body;
  const authKey = readAuthKey(body[authKeyField]);
  if (!isBase64Bytes(salt, 16)) throw new HttpError(400, 'invalid_payload');
  if (
    typeof iterations !== 'number' ||
    !Number.isInteger(iterations) ||
    iterations < KDF_MIN_ITERATIONS ||
    iterations > KDF_MAX_ITERATIONS
  ) {
    throw new HttpError(400, 'invalid_payload');
  }
  const bundle = keyBundle as { iv?: unknown; ciphertext?: unknown } | null;
  if (
    typeof bundle !== 'object' ||
    bundle === null ||
    !isBase64Bytes(bundle.iv, 12) ||
    !isBase64Text(bundle.ciphertext, LIMITS.maxKeyBundleChars)
  ) {
    throw new HttpError(400, 'invalid_payload');
  }
  return {
    salt,
    iterations,
    verifier: await authVerifier(env, authKey),
    bundleIv: bundle.iv,
    bundleCiphertext: bundle.ciphertext,
  };
}

async function checkPassword(request: Request, env: Env, user: UserRow, authKey: string) {
  await enforce(env, `auth-ip:${clientIp(request)}`, IP_AUTH_LIMIT.limit, IP_AUTH_LIMIT.windowMs);
  const failKey = `auth-fail:${user.username}`;
  const failures = await peek(env, failKey, USER_FAIL_LIMIT.windowMs);
  if (failures.count >= USER_FAIL_LIMIT.limit) throw tooMany(failures, USER_FAIL_LIMIT.windowMs);
  if (!safeEqual(await authVerifier(env, authKey), user.auth_verifier)) {
    await hit(env, failKey, USER_FAIL_LIMIT.windowMs);
    throw new HttpError(403, 'invalid_credentials');
  }
}

async function loadUser(env: Env, column: 'id' | 'username', value: string) {
  return env.DB.prepare(`SELECT * FROM users WHERE ${column} = ?`).bind(value).first<UserRow>();
}

function accountPayload(user: UserRow) {
  return {
    userId: user.id,
    username: user.username,
    salt: user.kdf_salt,
    iterations: user.kdf_iterations,
    keyBundle: { iv: user.key_bundle_iv, ciphertext: user.key_bundle_ciphertext },
    signPublicKey: user.sign_public_key,
  };
}

// ---------- handlers ----------

/** POST /api/auth/params { username } -> { salt, iterations } */
export async function params(request: Request, env: Env): Promise<Response> {
  await enforce(env, `params-ip:${clientIp(request)}`, IP_PARAMS_LIMIT.limit, IP_PARAMS_LIMIT.windowMs);
  const username = readUsername((await readJson(request, SMALL_BODY)).username);
  const user = await loadUser(env, 'username', username);
  if (user) return json({ salt: user.kdf_salt, iterations: user.kdf_iterations });
  return json({ salt: await decoySalt(env, username), iterations: KDF_DEFAULT_ITERATIONS });
}

/** POST /api/auth/signup -> { userId } + session cookie */
export async function signup(request: Request, env: Env): Promise<Response> {
  await enforce(env, `signup-ip:${clientIp(request)}`, IP_SIGNUP_LIMIT.limit, IP_SIGNUP_LIMIT.windowMs);
  const body = await readJson(request, SMALL_BODY);

  const codes = (env.INVITE_CODES ?? '')
    .split(',')
    .map((code) => code.trim())
    .filter(Boolean);
  if (codes.length === 0) throw new HttpError(403, 'signup_disabled');
  const invite = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
  if (!codes.some((code) => safeEqual(code, invite))) throw new HttpError(403, 'invalid_invite');

  const username = readUsername(body.username);
  const creds = await readCredentials(env, body, 'authKey');
  const signPublicKey = body.signPublicKey;
  if (!isBase64Bytes(signPublicKey, 32)) throw new HttpError(400, 'invalid_payload');
  try {
    await crypto.subtle.importKey('raw', fromBase64(signPublicKey), { name: 'Ed25519' }, false, [
      'verify',
    ]);
  } catch {
    throw new HttpError(400, 'invalid_payload');
  }

  const userId = crypto.randomUUID();
  const now = Date.now();
  try {
    await env.DB.prepare(
      `INSERT INTO users (id, username, kdf_salt, kdf_iterations, auth_verifier,
         key_bundle_iv, key_bundle_ciphertext, sign_public_key, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        userId,
        username,
        creds.salt,
        creds.iterations,
        creds.verifier,
        creds.bundleIv,
        creds.bundleCiphertext,
        signPublicKey,
        now,
        now
      )
      .run();
  } catch (err) {
    if (String(err).includes('UNIQUE')) throw new HttpError(409, 'username_taken');
    throw err;
  }
  const cookie = await createSession(request, env, userId);
  return json({ userId }, 200, { 'Set-Cookie': cookie });
}

/** POST /api/auth/login { username, authKey } -> account + session cookie */
export async function login(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request, SMALL_BODY);
  const username = readUsername(body.username);
  const authKey = readAuthKey(body.authKey);
  const user = await loadUser(env, 'username', username);
  if (!user) {
    // Same work and answer as a wrong password.
    await enforce(env, `auth-ip:${clientIp(request)}`, IP_AUTH_LIMIT.limit, IP_AUTH_LIMIT.windowMs);
    await authVerifier(env, authKey);
    throw new HttpError(403, 'invalid_credentials');
  }
  await checkPassword(request, env, user, authKey);
  const cookie = await createSession(request, env, user.id);
  return json(accountPayload(user), 200, { 'Set-Cookie': cookie });
}

/**
 * POST /api/auth/resume -> { share }
 * Called by a device that kept its vault keys ("keep me signed in"). Slides
 * the session expiry forward and returns the device share: half of the key
 * that wraps the stored vault keys. It is derived from the session, so the
 * stored keys become useless once the session ends (sign-out, expiry,
 * password change elsewhere, account deletion).
 */
export async function resume(request: Request, env: Env): Promise<Response> {
  const { user, token, expiresAt } = await requireSession(request, env);
  const share = toBase64(await hmac(env, 'device-share', utf8(user.sessionHash)));
  const now = Date.now();
  if (expiresAt - now > SESSION_TTL_MS - SESSION_RENEW_AFTER_MS) return json({ share });
  await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
    .bind(now + SESSION_TTL_MS, user.sessionHash)
    .run();
  return json({ share }, 200, {
    'Set-Cookie': sessionCookie(request, token, SESSION_TTL_MS / 1000),
  });
}

/** POST /api/auth/logout — always succeeds and clears the cookie. */
export async function logout(request: Request, env: Env): Promise<Response> {
  const token = readSessionToken(request);
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(await sessionHash(env, token))
      .run();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
}

/** A signed-in request that also proves the password (`authKey` in the body), for changes only the owner may make. */
async function requireOwner(request: Request, env: Env) {
  const authed = await requireUser(request, env);
  const body = await readJson(request, SMALL_BODY);
  const user = await loadUser(env, 'id', authed.id);
  if (!user) throw new HttpError(401, 'unauthenticated');
  await checkPassword(request, env, user, readAuthKey(body.authKey));
  return { authed, user, body };
}

/**
 * POST /api/auth/password { authKey, newAuthKey, salt, iterations, keyBundle }
 * Re-wraps the same vault keys under a new password; data is untouched.
 * Every other session of the account is signed out.
 */
export async function changePassword(request: Request, env: Env): Promise<Response> {
  const { authed, user, body } = await requireOwner(request, env);
  const creds = await readCredentials(env, body, 'newAuthKey');
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET kdf_salt = ?, kdf_iterations = ?, auth_verifier = ?,
         key_bundle_iv = ?, key_bundle_ciphertext = ?, updated_at = ?
       WHERE id = ?`
    ).bind(
      creds.salt,
      creds.iterations,
      creds.verifier,
      creds.bundleIv,
      creds.bundleCiphertext,
      Date.now(),
      user.id
    ),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(
      user.id,
      authed.sessionHash
    ),
  ]);
  const updated = await loadUser(env, 'id', user.id);
  if (!updated) throw new HttpError(401, 'unauthenticated');
  return json(accountPayload(updated));
}

/** POST /api/auth/delete { authKey } — removes the account and all its data. */
export async function deleteAccount(request: Request, env: Env): Promise<Response> {
  const { user } = await requireOwner(request, env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM vault_entries WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
}
