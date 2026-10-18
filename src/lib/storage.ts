/**
 * Browser storage that may be blocked, full or missing (private windows, locked-down
 * profiles): reads come back null, writes are skipped, and the app works without it.
 */

type Area = 'local' | 'session';

const areaOf = (area: Area) => (area === 'local' ? localStorage : sessionStorage);

export function storageGet(key: string, area: Area = 'local'): string | null {
  try {
    return areaOf(area).getItem(key);
  } catch {
    return null;
  }
}

/** Whether the storage can be used at all (it throws when blocked). */
export function storageReadable(area: Area = 'local'): boolean {
  try {
    areaOf(area).getItem('');
    return true;
  } catch {
    return false;
  }
}

export function storageSet(key: string, value: string, area: Area = 'local'): void {
  try {
    areaOf(area).setItem(key, value);
  } catch {
    // Blocked or full: whatever it would have remembered is simply forgotten.
  }
}

export function storageRemove(key: string, area: Area = 'local'): void {
  try {
    areaOf(area).removeItem(key);
  } catch {
    // Blocked: nothing to remove.
  }
}

/** The JSON value under `key`; null when absent, unreadable or not valid JSON. */
export function storageGetJson<T>(key: string, area: Area = 'local'): T | null {
  const raw = storageGet(key, area);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function storageSetJson(key: string, value: unknown, area: Area = 'local'): void {
  try {
    storageSet(key, JSON.stringify(value), area);
  } catch {
    // Not serialisable: nothing to remember.
  }
}
