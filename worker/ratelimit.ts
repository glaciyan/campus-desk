import { HttpError, type Env } from './http';

interface Window {
  count: number;
  window_start: number;
}

/** Increments a fixed-window counter and returns the window after the hit. */
export async function hit(env: Env, key: string, windowMs: number): Promise<Window> {
  const now = Date.now();
  if (Math.random() < 0.01) {
    await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
      .bind(now - 24 * 60 * 60 * 1000)
      .run();
  }
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start <= ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ?3 THEN ?2 ELSE window_start END
     RETURNING count, window_start`
  )
    .bind(key, now, now - windowMs)
    .first<Window>();
  return row ?? { count: 1, window_start: now };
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
