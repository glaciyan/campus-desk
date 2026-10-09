import type { AppData } from '../types';
import type { EncryptedVault } from './crypto';

const VAULT_KEY = 'study-kanban.vault';
const LEGACY_KEY = 'study-kanban.v1';

/** The encrypted vault plus the version it was last stored/pushed at. */
export interface StoredVault {
  vault: EncryptedVault;
  updatedAt: number;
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
    // Current shape: { vault, updatedAt }
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'vault' in parsed &&
      'updatedAt' in parsed &&
      isEncryptedVault((parsed as StoredVault).vault)
    ) {
      return parsed as StoredVault;
    }
    // Old shape: the vault itself, before server sync added versions.
    if (isEncryptedVault(parsed)) {
      return { vault: parsed, updatedAt: 0 };
    }
  } catch {
    // corrupted entry, treat as absent
  }
  return null;
}

export function saveVault(vault: EncryptedVault, updatedAt: number): void {
  try {
    localStorage.setItem(VAULT_KEY, JSON.stringify({ vault, updatedAt }));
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
