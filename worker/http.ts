export interface D1Result<T = unknown> {
  results?: T[];
  meta?: { changes?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  /** Runs the statements in order, in one transaction and one round trip. */
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface Env {
  DB: D1Database;
  /** Pepper for auth verifiers, session hashes and decoy salts. Never rotate. */
  SERVER_SECRET?: string;
  /** Comma-separated invite codes; signup is closed when unset. */
  INVITE_CODES?: string;
}

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  const res = new Response(JSON.stringify(data), { status, headers: BASE_HEADERS });
  new Headers(headers).forEach((value, name) => res.headers.append(name, value));
  return res;
}

/** An expected failure, rendered as `{ error: code, ...extra }`. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
    public headers: HeadersInit = {}
  ) {
    super(code);
  }
}

/** JSON body limit for everything but vault entries. */
export const SMALL_BODY = 16 * 1024;
/** Vault entries carry up to ~1.9 MB of base64 ciphertext. */
export const ENTRY_BODY = 2 * 1024 * 1024;

export async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new HttpError(413, 'payload_too_large');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'payload_too_large');
  try {
    const value = JSON.parse(text) as unknown;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? 'local';
}

/** Constant-time string comparison (for verifiers and invite codes). */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}
