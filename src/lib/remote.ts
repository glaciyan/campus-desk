import type { EncryptedVault } from './crypto';

// Empty URL means same origin (frontend served by the worker itself).
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const API_TOKEN = import.meta.env.VITE_API_TOKEN;

/** Sync is only enabled when a token is configured. */
export function isRemoteConfigured(): boolean {
  return Boolean(API_TOKEN);
}

/** The server has a different (newer) vault than the one this write was based on. */
export class SyncConflictError extends Error {
  constructor(public serverUpdatedAt: number) {
    super('Vault was modified elsewhere');
    this.name = 'SyncConflictError';
  }
}

export async function fetchRemoteVault(): Promise<{
  vault: EncryptedVault;
  updatedAt: number;
} | null> {
  const res = await fetch(`${API_URL}/vault`, {
    headers: { 'X-Auth-Token': API_TOKEN! },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /vault failed with ${res.status}`);
  return (await res.json()) as { vault: EncryptedVault; updatedAt: number };
}

export async function pushRemoteVault(
  vault: EncryptedVault,
  version: number,
  keepalive = false
): Promise<number> {
  const res = await fetch(`${API_URL}/vault`, {
    method: 'PUT',
    keepalive,
    headers: {
      'Content-Type': 'application/json',
      'X-Auth-Token': API_TOKEN!,
      'X-Vault-Version': String(version),
    },
    body: JSON.stringify({ vault }),
  });
  if (res.status === 409) {
    const body = (await res.json()) as { updatedAt?: number };
    throw new SyncConflictError(body.updatedAt ?? 0);
  }
  if (!res.ok) throw new Error(`PUT /vault failed with ${res.status}`);
  const body = (await res.json()) as { updatedAt: number };
  return body.updatedAt;
}
