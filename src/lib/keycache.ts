// Session-scoped cache for the unwrapped vault keys. sessionStorage survives
// page reloads but is wiped when the tab session ends. The password and the
// KEK derived from it are never written to any storage.
const KEY_CACHE = 'study-kanban.keys';

export interface CachedKeys {
  userId: string;
  username: string;
  /** exportVaultKeys() output. */
  keys: string;
}

export function loadCachedKeys(): CachedKeys | null {
  try {
    const raw = sessionStorage.getItem(KEY_CACHE);
    return raw ? (JSON.parse(raw) as CachedKeys) : null;
  } catch {
    return null;
  }
}

export function saveCachedKeys(value: CachedKeys): void {
  try {
    sessionStorage.setItem(KEY_CACHE, JSON.stringify(value));
  } catch {
    // storage unavailable, the user will just re-enter the password
  }
}

export function clearCachedKeys(): void {
  try {
    sessionStorage.removeItem(KEY_CACHE);
  } catch {
    // ignore
  }
}
