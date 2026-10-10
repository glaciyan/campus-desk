/**
 * Wire format shared by the browser and the Worker.
 *
 * Every vault write is one entry in a per-account hash chain:
 *
 *   header  = PROTOCOL \n userId \n seq \n kind \n prevHash
 *   message = header \n iv \n ciphertext
 *   hash    = SHA-256(message)            (base64)
 *   sig     = Ed25519(signKey, message)   (base64)
 *
 * The header is also the AES-GCM additional data, so a ciphertext cannot be
 * moved to another account, position or chain. The Worker verifies `sig`
 * against the account's public key and that `prevHash` is its current head,
 * so it only ever stores entries the account holder signed, in order. The
 * client re-verifies everything it pulls and refuses to go backwards.
 */

export const PROTOCOL = 'study-kanban/v2';
/** prevHash of the first entry in a chain. */
export const GENESIS_HASH = 'genesis';

export type EntryKind = 'delta' | 'snapshot';

/** An entry as pushed by the client (the server computes the hash). */
export interface SignedEntry {
  seq: number;
  kind: EntryKind;
  prevHash: string;
  iv: string; // base64
  ciphertext: string; // base64
  sig: string; // base64 Ed25519 signature over entryMessage()
}

/** An entry as stored and served by the Worker. */
export interface VaultEntry extends SignedEntry {
  hash: string;
  createdAt: number;
}

export interface ChainHead {
  seq: number;
  hash: string;
}

export const EMPTY_HEAD: ChainHead = { seq: 0, hash: GENESIS_HASH };

/** AES-GCM wrapped data (key bundle, local cache, ...). */
export interface Sealed {
  iv: string;
  ciphertext: string;
}

export const KDF_DEFAULT_ITERATIONS = 600_000;
export const KDF_MIN_ITERATIONS = 600_000;
export const KDF_MAX_ITERATIONS = 10_000_000;

export const LIMITS = {
  /** D1 caps a row at 2 MB; ciphertext is base64 text. */
  maxCiphertextChars: 1_900_000,
  /** Key bundle: a wrapped AES key plus an Ed25519 JWK. */
  maxKeyBundleChars: 4_096,
} as const;

/** Lowercase, 3-32 chars, starting alphanumeric. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value);
}

export function entryHeader(userId: string, seq: number, kind: EntryKind, prevHash: string): string {
  return `${PROTOCOL}\n${userId}\n${seq}\n${kind}\n${prevHash}`;
}

export function entryMessage(userId: string, entry: SignedEntry): Uint8Array<ArrayBuffer> {
  return utf8(
    `${entryHeader(userId, entry.seq, entry.kind, entry.prevHash)}\n${entry.iv}\n${entry.ciphertext}`
  );
}

export async function entryHash(userId: string, entry: SignedEntry): Promise<string> {
  return sha256Base64(entryMessage(userId, entry));
}

export function utf8(value: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(value);
}

export async function sha256Base64(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

/** Base64 text of at most `maxChars` characters, checked without decoding. */
export function isBase64Text(value: unknown, maxChars: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxChars &&
    value.length % 4 === 0 &&
    BASE64_RE.test(value)
  );
}

/** Base64 that decodes to exactly `length` bytes. */
export function isBase64Bytes(value: unknown, length: number): value is string {
  return isBase64Text(value, Math.ceil(length / 3) * 4) && fromBase64(value).length === length;
}
