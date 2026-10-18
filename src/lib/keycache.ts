import type { Sealed } from '../../shared/protocol';
import { storageGet, storageGetJson, storageRemove, storageSet, storageSetJson } from './storage';

// Session-scoped cache for the unwrapped vault keys. sessionStorage survives
// page reloads but is wiped when the tab session ends. The password and the
// KEK derived from it are never written to any storage.
const KEY_CACHE = 'study-kanban.keys';

interface CachedKeys {
  userId: string;
  username: string;
  /** exportVaultKeys() output. */
  keys: string;
}

export const loadCachedKeys = () => storageGetJson<CachedKeys>(KEY_CACHE, 'session');

/** Without storage the user just re-enters the password. */
export const saveCachedKeys = (value: CachedKeys) => storageSetJson(KEY_CACHE, value, 'session');

export const clearCachedKeys = () => storageRemove(KEY_CACHE, 'session');

// ---------- "keep me signed in" ----------
//
// The vault keys of one account, sealed with a key derived from a
// non-extractable device key and a share only the live server session hands
// out (see crypto.ts). IndexedDB because CryptoKey objects can be stored there
// without ever exporting their bytes.

const DB_NAME = 'study-kanban';
const STORE = 'device';
const RECORD = 'remembered';
const KEEP_PREF = 'study-kanban.keep-signed-in';

interface RememberedDevice {
  userId: string;
  username: string;
  deviceKey: CryptoKey;
  sealed: Sealed;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadRememberedDevice(): Promise<RememberedDevice | null> {
  try {
    return ((await withStore('readonly', (store) => store.get(RECORD))) as RememberedDevice) ?? null;
  } catch {
    return null;
  }
}

export async function saveRememberedDevice(value: RememberedDevice): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.put(value, RECORD));
  } catch {
    // storage unavailable, the user will just re-enter the password
  }
}

export async function clearRememberedDevice(): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(RECORD));
  } catch {
    // ignore
  }
}

/** The sign-in checkbox remembers its last state on this device. */
export const loadKeepSignedIn = () => storageGet(KEEP_PREF) === 'true';

export const saveKeepSignedIn = (value: boolean) => storageSet(KEEP_PREF, String(value));
