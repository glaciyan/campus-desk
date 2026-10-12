import type { ChainHead, Sealed } from '../../shared/protocol';

/**
 * Local persistence. Nothing here is plaintext except account metadata the
 * server also knows (username, KDF params, public key):
 *
 *   study-kanban.accounts        { [username]: LocalAccount } — lets a known
 *                                account unlock offline (KDF params + the
 *                                KEK-wrapped key bundle)
 *   study-kanban.last-user       username to prefill on the sign-in screen
 *   study-kanban.state.<userId>  LocalState, sealed with the account's DEK
 */

const ACCOUNTS_KEY = 'study-kanban.accounts';
const LAST_USER_KEY = 'study-kanban.last-user';
const STATE_PREFIX = 'study-kanban.state.';
// Storage written by versions before accounts existed.
const OBSOLETE_LOCAL_KEYS = ['study-kanban.vault', 'study-kanban.v1', 'study-kanban.table.v1'];
const OBSOLETE_LOCAL_PREFIX = 'study-kanban.legacy-dismissed.';
const OBSOLETE_SESSION_KEYS = ['study-kanban.key'];

export interface LocalAccount {
  userId: string;
  username: string;
  salt: string;
  iterations: number;
  keyBundle: Sealed;
  signPublicKey: string;
}

/**
 * The synced chain head plus two encrypted states: `base` is the state at
 * `head`, `current` holds unsynced local edits on top of it (null when there
 * are none), so pending edits survive a reload and still get pushed.
 */
export interface LocalState {
  head: ChainHead;
  latestSnapshot: { seq: number; createdAt: number };
  base: Sealed | null;
  current: Sealed | null;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable or full; the server copy remains
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function loadAccounts(): Record<string, LocalAccount> {
  return read<Record<string, LocalAccount>>(ACCOUNTS_KEY) ?? {};
}

export function loadAccount(username: string): LocalAccount | null {
  return loadAccounts()[username] ?? null;
}

export function saveAccount(account: LocalAccount): void {
  write(ACCOUNTS_KEY, { ...loadAccounts(), [account.username]: account });
  write(LAST_USER_KEY, account.username);
}

export function hasAnyAccount(): boolean {
  return Object.keys(loadAccounts()).length > 0;
}

/** Forgets an account on this device, including its encrypted state. */
export function removeAccount(account: LocalAccount): void {
  const accounts = loadAccounts();
  delete accounts[account.username];
  write(ACCOUNTS_KEY, accounts);
  remove(STATE_PREFIX + account.userId);
  if (read<string>(LAST_USER_KEY) === account.username) remove(LAST_USER_KEY);
}

export function lastUsername(): string {
  return read<string>(LAST_USER_KEY) ?? '';
}

export function loadState(userId: string): LocalState | null {
  return read<LocalState>(STATE_PREFIX + userId);
}

export function saveState(userId: string, state: LocalState): void {
  write(STATE_PREFIX + userId, state);
}

/**
 * Removes what pre-accounts versions left behind: the old password vault,
 * pre-encryption plaintext tasks and the old session key cache. Their data
 * now lives in the accounts' vaults.
 */
export function purgeObsoleteStorage(): void {
  try {
    for (const key of OBSOLETE_LOCAL_KEYS) localStorage.removeItem(key);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(OBSOLETE_LOCAL_PREFIX)) localStorage.removeItem(key);
    }
    for (const key of OBSOLETE_SESSION_KEYS) sessionStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}
