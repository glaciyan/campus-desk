import { HttpError, type D1Result, type Env } from './http';

interface Window {
  count: number;
  window_start: number;
}

/** The counter upsert's conflict clause, given the SQL params for now and the window cutoff. */
const upsertCount = (now: string, cutoff: string) => `ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start <= ${cutoff} THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ${cutoff} THEN ${now} ELSE window_start END
     RETURNING count, window_start`;

/** Now and then drops windows nobody has hit for a day. */
async function sweep(env: Env, now: number) {
  if (Math.random() < 0.01) {
    await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
      .bind(now - 24 * 60 * 60 * 1000)
      .run();
  }
}

/** Increments a fixed-window counter and returns the window after the hit. */
export async function hit(env: Env, key: string, windowMs: number): Promise<Window> {
  const now = Date.now();
  await sweep(env, now);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ${upsertCount('?2', '?3')}`
  )
    .bind(key, now, now - windowMs)
    .first<Window>();
  return row ?? { count: 1, window_start: now };
}

/**
 * `hit` for the user of a batched session (see `batchedSession` in auth.ts):
 * counts `prefix + userId` inside the caller's batch. Pass its result to
 * `enforceBatched`; an invalid session counts nothing.
 */
export function hitForSession(env: Env, session: { hash: string; now: number }, prefix: string, windowMs: number) {
  return env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count)
     SELECT ?3 || user_id, ?2, 1 FROM sessions WHERE token_hash = ?1 AND expires_at >= ?2
     ${upsertCount('?2', '?4')}`
  ).bind(session.hash, session.now, prefix, session.now - windowMs);
}

/** Throws 429 when a `hitForSession` result is over `limit`. */
export async function enforceBatched(env: Env, result: D1Result, limit: number, windowMs: number) {
  const now = Date.now();
  await sweep(env, now);
  const window = (result.results?.[0] as Window | undefined) ?? { count: 1, window_start: now };
  if (window.count > limit) throw tooMany(window, windowMs);
}

/** Current count of a window without incrementing it. */
export async function peek(env: Env, key: string, windowMs: number): Promise<Window> {
  const row = await env.DB.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<Window>();
  if (!row || row.window_start <= Date.now() - windowMs) {
    return { count: 0, window_start: Date.now() };
  }
  return row;
}

export function tooMany(window: Window, windowMs: number): HttpError {
  const retryAfter = Math.max(1, Math.ceil((window.window_start + windowMs - Date.now()) / 1000));
  return new HttpError(429, 'rate_limited', { retryAfter }, { 'Retry-After': String(retryAfter) });
}

/** Counts one attempt and throws 429 once `limit` is exceeded in the window. */
export async function enforce(env: Env, key: string, limit: number, windowMs: number) {
  const window = await hit(env, key, windowMs);
  if (window.count > limit) throw tooMany(window, windowMs);
}
