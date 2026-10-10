import type { AppData } from '../types';
import type { EncryptedVault } from './crypto';

const VAULT_KEY = 'study-kanban.vault';
const LEGACY_KEY = 'study-kanban.v1';

/** The encrypted vault plus the server revision it was last synced at. */
export interface StoredVault {
  vault: EncryptedVault;
  revision: number;
}

function isEncryptedVault(value: unknown): value is EncryptedVault {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as EncryptedVault).salt === 'string' &&
    typeof (value as EncryptedVault).iv === 'string' &&
    typeof (value as EncryptedVault).ciphertext === 'string'
  );
}

export function loadVault(): StoredVault | null {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    // Current shape: { vault, revision }
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'vault' in parsed &&
      isEncryptedVault((parsed as StoredVault).vault)
    ) {
      const revision = (parsed as { revision?: unknown }).revision;
      // A numeric revision is the current shape; anything else (the old
      // `updatedAt` timestamp) maps to 0, forcing a full fetch on next boot.
      if (typeof revision === 'number' && Number.isFinite(revision) && revision >= 0) {
        return parsed as StoredVault;
      }
      return { vault: (parsed as StoredVault).vault, revision: 0 };
    }
    // Old shape: the vault itself, before server sync added versions.
    if (isEncryptedVault(parsed)) {
      return { vault: parsed, revision: 0 };
    }
  } catch {
    // corrupted entry, treat as absent
  }
  return null;
}

export function saveVault(vault: EncryptedVault, revision: number): void {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify({ vault, revision }));
  } catch {
    // storage unavailable, ignore
  }
}

/** Pre-encryption plaintext data from earlier versions of the app. */
export function loadLegacyData(): AppData | null {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppData;
  } catch {
    return null;
  }
}

export function clearLegacyData(): void {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}
