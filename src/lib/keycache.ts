// Session-scoped cache for the derived AES key. sessionStorage survives page
// reloads but is wiped when the tab session ends, and the master password is
// never written to any storage.
const KEY_CACHE = 'study-kanban.key';

export function loadCachedKey(): string | null {
  try {
    return sessionStorage.getItem(KEY_CACHE);
  } catch {
    return null;
  }
}

export function saveCachedKey(raw: string): void {
  try {
    sessionStorage.setItem(KEY_CACHE, raw);
  } catch {
    // storage unavailable, user will just re-enter the password
  }
}

export function clearCachedKey(): void {
  try {
    sessionStorage.removeItem(KEY_CACHE);
  } catch {
    // ignore
  }
}
