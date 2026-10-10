import type { AppData } from '../types';

export const KDF_ITERATIONS = 600_000;

export interface EncryptedVault {
  version: 1;
  kdf: 'PBKDF2-SHA256';
  salt: string; // base64
  iterations: number;
  iv: string; // base64
  ciphertext: string; // base64
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Wrong password');
    this.name = 'WrongPasswordError';
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Derives the AES key from the password. The key is extractable so it can be
 * exported into the session key cache; the password itself is never stored.
 */
async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

async function encryptJsonPayload(
  key: CryptoKey,
  json: string
): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(json)
  );
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

/** Creates a new vault with a fresh salt for the given password. */
export async function createVault(
  password: string,
  data: AppData
): Promise<{ vault: EncryptedVault; key: CryptoKey }> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, KDF_ITERATIONS);
  const { iv, ciphertext } = await encryptJsonPayload(key, JSON.stringify(data));
  return {
    vault: {
      version: 1,
      kdf: 'PBKDF2-SHA256',
      salt: toBase64(salt),
      iterations: KDF_ITERATIONS,
      iv,
      ciphertext,
    },
    key,
  };
}

/** Encrypts data with an already-derived key, reusing the vault's salt. */
export async function encryptData(
  key: CryptoKey,
  data: AppData,
  salt: string,
  iterations: number
): Promise<EncryptedVault> {
  const { iv, ciphertext } = await encryptJsonPayload(key, JSON.stringify(data));
  return { version: 1, kdf: 'PBKDF2-SHA256', salt, iterations, iv, ciphertext };
}

/** An encrypted incremental change, separate from the full vault blob. */
export interface EncryptedDelta {
  iv: string; // base64
  ciphertext: string; // base64
}

/** Encrypts an arbitrary JSON-serializable value with an already-derived key. */
export async function encryptJson(
  key: CryptoKey,
  value: unknown
): Promise<EncryptedDelta> {
  const { iv, ciphertext } = await encryptJsonPayload(key, JSON.stringify(value));
  return { iv, ciphertext };
}

/** Decrypts a JSON payload. Throws WrongPasswordError on auth failure. */
export async function decryptJson(payload: EncryptedDelta, key: CryptoKey): Promise<string> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(payload.iv) },
      key,
      fromBase64(payload.ciphertext)
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new WrongPasswordError();
  }
}

/** Decrypts the vault with an existing key. Throws WrongPasswordError on failure. */
export async function decryptVault(vault: EncryptedVault, key: CryptoKey): Promise<AppData> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(vault.iv) },
      key,
      fromBase64(vault.ciphertext)
    );
    return JSON.parse(new TextDecoder().decode(plaintext)) as AppData;
  } catch {
    throw new WrongPasswordError();
  }
}

/** Derives the key and decrypts the vault. Throws WrongPasswordError on a bad password. */
export async function unlockVault(
  vault: EncryptedVault,
  password: string
): Promise<{ key: CryptoKey; data: AppData }> {
  const key = await deriveKey(password, fromBase64(vault.salt), vault.iterations);
  const data = await decryptVault(vault, key);
  return { key, data };
}

/** Exports a derived key as base64 for the session key cache. */
export async function exportKey(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', key);
  return toBase64(new Uint8Array(raw));
}

/** Restores a cached key. Throws if the cache is corrupt. */
export async function importCachedKey(raw: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    fromBase64(raw),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
