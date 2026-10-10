/**
 * All browser-side cryptography.
 *
 *   password ──PBKDF2-SHA256(salt, iterations)──► root (256 bit)
 *     root ──HKDF "auth"──► authKey   sent at login; the server keeps only an HMAC of it
 *     root ──HKDF "kek" ──► KEK       never leaves the browser
 *   KEK wraps the key bundle: { dek: AES-256-GCM vault key, sign: Ed25519 JWK }
 *
 * Vault entries are encrypted with the DEK (header as additional data) and
 * signed with the Ed25519 key, see shared/protocol.ts. A password change only
 * re-wraps the bundle; the data keys and every stored entry stay valid.
 *
 * "Keep me signed in" stores the vault keys on the device, sealed with
 *   HKDF(device key, salt = server share) ──► AES-256-GCM
 * where the device key is a non-extractable CryptoKey kept in IndexedDB and
 * the share is released by the server only to a live session.
 */
import {
  entryHash,
  entryHeader,
  entryMessage,
  fromBase64,
  PROTOCOL,
  toBase64,
  utf8,
  type EntryKind,
  type Sealed,
  type SignedEntry,
  type VaultEntry,
} from '../../shared/protocol';

export { KDF_DEFAULT_ITERATIONS as KDF_ITERATIONS } from '../../shared/protocol';

export class WrongPasswordError extends Error {
  constructor() {
    super('Wrong password');
    this.name = 'WrongPasswordError';
  }
}

/** Server data that fails signature, hash or decryption checks. */
export class IntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IntegrityError';
  }
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

async function seal(key: CryptoKey, plaintext: Uint8Array<ArrayBuffer>, aad: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(aad) },
    key,
    plaintext
  );
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

/** Throws on authentication failure (wrong key, tampering, wrong AAD). */
async function open(key: CryptoKey, sealed: Sealed, aad: string): Promise<Uint8Array> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData: utf8(aad) },
    key,
    fromBase64(sealed.ciphertext)
  );
  return new Uint8Array(plaintext);
}

// ---------- password -> account secrets ----------

export interface AccountSecrets {
  /** Proves knowledge of the password to the server (base64, 32 bytes). */
  authKey: string;
  /** Wraps the key bundle; non-extractable, never leaves the browser. */
  kek: CryptoKey;
}

export function newSalt(): string {
  return toBase64(randomBytes(16));
}

export async function deriveAccountSecrets(
  password: string,
  salt: string,
  iterations: number
): Promise<AccountSecrets> {
  const material = await crypto.subtle.importKey('raw', utf8(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const root = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromBase64(salt), iterations, hash: 'SHA-256' },
    material,
    256
  );
  const hkdf = await crypto.subtle.importKey('raw', root, 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ]);
  const hkdfParams = (info: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: new Uint8Array(new ArrayBuffer(0)),
    info: utf8(`${PROTOCOL} ${info}`),
  });
  const authKey = await crypto.subtle.deriveBits(hkdfParams('auth'), hkdf, 256);
  const kek = await crypto.subtle.deriveKey(
    hkdfParams('kek'),
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  return { authKey: toBase64(new Uint8Array(authKey)), kek };
}

// ---------- vault keys ----------

export interface VaultKeys {
  dek: CryptoKey;
  signKey: CryptoKey;
  verifyKey: CryptoKey;
  /** Raw Ed25519 public key, base64. */
  signPublicKey: string;
}

interface KeyBundlePlain {
  v: 2;
  dek: string; // base64 raw AES key
  sign: JsonWebKey; // Ed25519 private JWK (includes x)
}

const BUNDLE_AAD = `${PROTOCOL} key-bundle`;

async function keysFromPlain(plain: KeyBundlePlain): Promise<VaultKeys> {
  const dek = await crypto.subtle.importKey('raw', fromBase64(plain.dek), 'AES-GCM', true, [
    'encrypt',
    'decrypt',
  ]);
  const signKey = await crypto.subtle.importKey('jwk', plain.sign, { name: 'Ed25519' }, true, [
    'sign',
  ]);
  const publicJwk: JsonWebKey = { kty: 'OKP', crv: 'Ed25519', x: plain.sign.x };
  const verifyKey = await crypto.subtle.importKey('jwk', publicJwk, { name: 'Ed25519' }, true, [
    'verify',
  ]);
  const signPublicKey = toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', verifyKey)));
  return { dek, signKey, verifyKey, signPublicKey };
}

async function keysToPlain(keys: VaultKeys): Promise<KeyBundlePlain> {
  return {
    v: 2,
    dek: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', keys.dek))),
    sign: await crypto.subtle.exportKey('jwk', keys.signKey),
  };
}

/** Fresh random vault keys for a new account. */
export async function generateVaultKeys(): Promise<VaultKeys> {
  const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return keysFromPlain({
    v: 2,
    dek: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', dek))),
    sign: jwk,
  });
}

export async function wrapVaultKeys(kek: CryptoKey, keys: VaultKeys): Promise<Sealed> {
  return seal(kek, utf8(JSON.stringify(await keysToPlain(keys))), BUNDLE_AAD);
}

/** Throws WrongPasswordError when the KEK does not open the bundle. */
export async function unwrapVaultKeys(kek: CryptoKey, bundle: Sealed): Promise<VaultKeys> {
  let plain: KeyBundlePlain;
  try {
    plain = JSON.parse(new TextDecoder().decode(await open(kek, bundle, BUNDLE_AAD)));
  } catch {
    throw new WrongPasswordError();
  }
  return keysFromPlain(plain);
}

/** Serializes unwrapped keys for the per-tab session cache. */
export async function exportVaultKeys(keys: VaultKeys): Promise<string> {
  return JSON.stringify(await keysToPlain(keys));
}

export async function importVaultKeys(raw: string): Promise<VaultKeys> {
  return keysFromPlain(JSON.parse(raw) as KeyBundlePlain);
}

// ---------- device-held vault keys ----------

/** Random, non-extractable HKDF key that stays in this browser's IndexedDB. */
export async function newDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', randomBytes(32), 'HKDF', false, ['deriveKey']);
}

const deviceAad = (userId: string) => `${PROTOCOL} device-keys\n${userId}`;

async function deviceWrappingKey(deviceKey: CryptoKey, share: string, userId: string) {
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: fromBase64(share), info: utf8(deviceAad(userId)) },
    deviceKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** `share` comes from the server session ('' for local-only builds). */
export async function sealDeviceKeys(
  deviceKey: CryptoKey,
  share: string,
  userId: string,
  keys: VaultKeys
): Promise<Sealed> {
  const key = await deviceWrappingKey(deviceKey, share, userId);
  return seal(key, utf8(JSON.stringify(await keysToPlain(keys))), deviceAad(userId));
}

/** Throws when the share or device key does not match (e.g. a new session). */
export async function openDeviceKeys(
  deviceKey: CryptoKey,
  share: string,
  userId: string,
  sealed: Sealed
): Promise<VaultKeys> {
  const key = await deviceWrappingKey(deviceKey, share, userId);
  const plain = await open(key, sealed, deviceAad(userId));
  return keysFromPlain(JSON.parse(new TextDecoder().decode(plain)) as KeyBundlePlain);
}

// ---------- vault entries ----------

/** Encrypts and signs a chain entry. */
export async function sealEntry(
  keys: VaultKeys,
  userId: string,
  seq: number,
  kind: EntryKind,
  prevHash: string,
  payload: unknown
): Promise<SignedEntry & { hash: string }> {
  const { iv, ciphertext } = await seal(
    keys.dek,
    utf8(JSON.stringify(payload)),
    entryHeader(userId, seq, kind, prevHash)
  );
  const unsigned = { seq, kind, prevHash, iv, ciphertext, sig: '' };
  const sig = await crypto.subtle.sign({ name: 'Ed25519' }, keys.signKey, entryMessage(userId, unsigned));
  const entry = { ...unsigned, sig: toBase64(new Uint8Array(sig)) };
  return { ...entry, hash: await entryHash(userId, entry) };
}

/** Verifies signature and hash, then decrypts. Throws IntegrityError. */
export async function openEntry<T>(keys: VaultKeys, userId: string, entry: VaultEntry): Promise<T> {
  const message = entryMessage(userId, entry);
  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      { name: 'Ed25519' },
      keys.verifyKey,
      fromBase64(entry.sig),
      message
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new IntegrityError(`entry ${entry.seq}: bad signature`);
  if ((await entryHash(userId, entry)) !== entry.hash) {
    throw new IntegrityError(`entry ${entry.seq}: hash mismatch`);
  }
  try {
    const plain = await open(keys.dek, entry, entryHeader(userId, entry.seq, entry.kind, entry.prevHash));
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    throw new IntegrityError(`entry ${entry.seq}: cannot decrypt`);
  }
}

// ---------- local cache ----------

const localAad = (userId: string) => `${PROTOCOL} local\n${userId}`;

export async function sealLocal(keys: VaultKeys, userId: string, value: unknown): Promise<Sealed> {
  return seal(keys.dek, utf8(JSON.stringify(value)), localAad(userId));
}

export async function openLocal<T>(keys: VaultKeys, userId: string, sealed: Sealed): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await open(keys.dek, sealed, localAad(userId)))) as T;
}
