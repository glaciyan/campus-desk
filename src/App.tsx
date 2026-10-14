import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from './types';
import { seed } from './seed';
import {
  EMPTY_HEAD,
  isValidUsername,
  normalizeUsername,
  type ChainHead,
} from '../shared/protocol';
import {
  deriveAccountSecrets,
  exportVaultKeys,
  generateVaultKeys,
  importVaultKeys,
  IntegrityError,
  KDF_ITERATIONS,
  newDeviceKey,
  newSalt,
  openDeviceKeys,
  openEntry,
  openLocal,
  sealDeviceKeys,
  sealEntry,
  sealLocal,
  unwrapVaultKeys,
  wrapVaultKeys,
  WrongPasswordError,
  type VaultKeys,
} from './lib/crypto';
import {
  hasAnyAccount,
  lastUsername,
  loadAccount,
  loadState,
  purgeObsoleteStorage,
  removeAccount,
  saveAccount,
  saveState,
  type LocalAccount,
} from './lib/vault';
import {
  clearCachedKeys,
  clearRememberedDevice,
  loadCachedKeys,
  loadKeepSignedIn,
  loadRememberedDevice,
  saveCachedKeys,
  saveKeepSignedIn,
  saveRememberedDevice,
} from './lib/keycache';
import {
  ApiError,
  changePassword,
  deleteAccount,
  fetchHistory,
  fetchKdfParams,
  fetchRemoteState,
  fetchStateAt,
  isRemoteConfigured,
  login,
  logout,
  OfflineError,
  pushEntry,
  resumeSession,
  SessionExpiredError,
  signup,
  SyncConflictError,
  type RemoteState,
} from './lib/remote';
import { ChainBreakError, openChain } from './lib/chain';
import {
  applyDelta,
  changeCount,
  describeDelta,
  describeSnapshot,
  diffAppData,
  overlaps,
  summarizeDelta,
  type VaultDelta,
} from './lib/sync';
import { syncDebug } from './lib/debug';
import Workspace, { type ConflictInfo, type HistoryRow } from './components/Workspace';
import VaultGate, { type GateMode } from './components/VaultGate';
import type { SyncState } from './jobs';

// A delta is replaced by a full snapshot when it grows to this share of the
// whole payload, when this many deltas piled up since the last snapshot, or
// when the last snapshot is older than a day (snapshots are the restore
// points of the version history).
const SNAPSHOT_SIZE_SHARE = 0.5;
const SNAPSHOT_DELTA_LIMIT = 100;
const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** While pushes fail (sync status in the island), retry this often. */
const SYNC_RETRY_MS = 30_000;
/**
 * Focusing the tab pulls only if we last heard the server's head longer ago
 * than this (a pull, or a push it accepted), so switching windows back and
 * forth costs at most one request.
 */
const PULL_MIN_INTERVAL_MS = 15_000;

type Theme = 'light' | 'dark';
const THEME_KEY = 'study-kanban.theme';

function initialTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface Session {
  account: LocalAccount;
  keys: VaultKeys;
}

/** No local copy and no server to download one from. */
class OfflineNoDataError extends Error {}

function authErrorMessage(err: unknown): string {
  if (err instanceof WrongPasswordError) return 'Wrong username or password.';
  if (err instanceof OfflineNoDataError) {
    return "Can't reach the server to download your tasks. Try again when you're online.";
  }
  if (err instanceof OfflineError) return "Can't reach the server. Check your connection.";
  if (err instanceof IntegrityError || err instanceof ChainBreakError) {
    return 'Your data on the server failed its integrity check, so it was not loaded.';
  }
  if (err instanceof DOMException && err.name === 'NotSupportedError') {
    return 'This browser lacks the required cryptography (Ed25519). Please update it.';
  }
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'invalid_credentials':
        return 'Wrong username or password.';
      case 'rate_limited':
        return `Too many attempts. Try again in ${Math.ceil((err.retryAfter ?? 60) / 60)} min.`;
      case 'invalid_username':
        return 'Usernames are 3–32 characters: letters, digits, dots, dashes or underscores.';
      case 'username_taken':
        return 'That username is taken.';
      case 'signup_disabled':
        return 'Sign-up is closed on this server.';
      case 'invalid_invite':
        return 'That invite code is not valid.';
    }
  }
  return 'Something went wrong. Please try again.';
}

export default function App() {
  const remoteEnabled = isRemoteConfigured();

  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const [gateMode, setGateMode] = useState<GateMode>(() =>
    hasAnyAccount() || remoteEnabled ? 'signin' : 'signup'
  );
  const [data, setData] = useState<AppData | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [dragging, setDragging] = useState(false);
  // Raised when the server state cannot simply be merged: overlapping edits,
  // a chain that does not extend ours (rollback/fork) or failed integrity
  // checks. Local edits are kept until the user chooses.
  const [conflict, setConflictState] = useState<ConflictInfo | null>(null);
  /** Edits the server has not taken (a failed push), for the island; null when in sync. */
  const [syncTrouble, setSyncTrouble] = useState<SyncState | null>(null);

  const sessionRef = useRef<Session | null>(null);
  // Server chain head the locally applied state is based on.
  const headRef = useRef<ChainHead>(EMPTY_HEAD);
  // Latest server snapshot (compaction / restore-point heuristic).
  const latestSnapshotRef = useRef({ seq: 0, createdAt: 0 });
  // The state as of headRef — the base every delta is diffed against.
  const baseRef = useRef<AppData | null>(null);
  const dataRef = useRef<AppData | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const pullingRef = useRef(false);
  /** When we last saw the server's head (pull or accepted push); see PULL_MIN_INTERVAL_MS. */
  const lastPullRef = useRef(0);
  const conflictRef = useRef<ConflictInfo | null>(null);

  dataRef.current = data;

  const setConflict = useCallback((value: ConflictInfo | null) => {
    conflictRef.current = value;
    setConflictState(value);
  }, []);

  const showState = useCallback((state: AppData | null) => {
    dataRef.current = state;
    setData(state);
  }, []);

  // Keeps the local encrypted cache current: the synced base plus any
  // unsynced edits, so they survive reloads and still get pushed later.
  const persistLocal = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    const { account, keys } = session;
    const base = baseRef.current;
    const current = dataRef.current;
    saveState(account.userId, {
      head: headRef.current,
      latestSnapshot: latestSnapshotRef.current,
      base: base ? await sealLocal(keys, account.userId, base) : null,
      current: current && current !== base ? await sealLocal(keys, account.userId, current) : null,
    });
  }, []);

  /** Closes the vault in this tab. */
  const reset = useCallback(() => {
    sessionRef.current = null;
    baseRef.current = null;
    headRef.current = EMPTY_HEAD;
    lastPullRef.current = 0;
    dirtyRef.current = false;
    clearCachedKeys();
    showState(null);
    setConflict(null);
    setError(null);
  }, [showState, setConflict]);

  /** Closes the vault and forgets "keep me signed in": the password is needed next time. */
  const lock = useCallback(() => {
    reset();
    void clearRememberedDevice();
  }, [reset]);

  const expireSession = useCallback(() => {
    syncDebug('session expired; locking');
    lock();
    setGateMode('signin');
    setNotice(
      'Your session ended (expired, or the password was changed). Sign in again to keep syncing. Unsynced changes are kept on this device.'
    );
  }, [lock]);

  const adoptState = useCallback(
    async (state: AppData, head: ChainHead) => {
      syncDebug(`adopted server state (${state.tasks.length} tasks) at seq ${head.seq}`);
      headRef.current = head;
      baseRef.current = state;
      dirtyRef.current = false;
      setConflict(null);
      showState(state);
      await persistLocal();
    },
    [persistLocal, setConflict, showState]
  );

  /** The full server state, verified from scratch; null if unavailable. */
  const loadFullRemote = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return null;
    try {
      const remote = await fetchRemoteState(0);
      if (!remote) return null;
      const opened = await openChain(
        session.keys,
        session.account.userId,
        EMPTY_HEAD,
        null,
        remote.snapshot,
        remote.deltas,
        remote.head
      );
      latestSnapshotRef.current = remote.latestSnapshot;
      return opened;
    } catch {
      return null;
    }
  }, []);

  /**
   * Verifies a server response against our head. Returns the resulting
   * state, or raises the matching conflict banner and returns null.
   */
  const verifyRemote = useCallback(
    async (remote: RemoteState) => {
      const session = sessionRef.current;
      if (!session) return null;
      try {
        const opened = await openChain(
          session.keys,
          session.account.userId,
          headRef.current,
          baseRef.current,
          remote.snapshot,
          remote.deltas,
          remote.head
        );
        latestSnapshotRef.current = remote.latestSnapshot;
        return opened;
      } catch (err) {
        if (err instanceof ChainBreakError) {
          syncDebug(`server chain does not extend ours: ${err.message}`);
          const full = await loadFullRemote();
          setConflict({
            reason: 'rollback',
            head: full?.head ?? remote.head,
            theirs: full?.state ?? null,
          });
        } else {
          syncDebug('server entries failed verification', err);
          setConflict({ reason: 'integrity', head: remote.head, theirs: null });
        }
        return null;
      }
    },
    [loadFullRemote, setConflict]
  );

  // The server moved past our head. Fetch what we missed (unless a rejected
  // push already brought it along) and either merge automatically (disjoint
  // edits) or raise the banner when both sides touched the same entities —
  // never silently drop either side.
  const resolveConflict = useCallback(
    async (localState: AppData, missed?: RemoteState) => {
      const base = baseRef.current;
      if (!sessionRef.current || !base) return;
      let remote: RemoteState | null;
      try {
        remote = missed ?? (await fetchRemoteState(headRef.current.seq));
        lastPullRef.current = Date.now();
      } catch (err) {
        if (err instanceof SessionExpiredError) expireSession();
        return; // Server unreachable; the next save retries the push.
      }
      if (!remote) {
        // The server has no data although we synced before.
        setConflict({ reason: 'rollback', head: EMPTY_HEAD, theirs: null });
        return;
      }
      const opened = await verifyRemote(remote);
      if (!opened) return;
      const theirs = opened.state;
      const mine = diffAppData(base, localState);
      const server = diffAppData(base, theirs);
      if (overlaps(mine, server ? [server] : [])) {
        syncDebug(
          'conflict: edits overlap ->',
          `mine ${mine ? summarizeDelta(mine) : '(none)'},`,
          `server ${server ? summarizeDelta(server) : '(none)'}`
        );
        setConflict({ reason: 'overlap', head: opened.head, theirs });
        return;
      }
      // Disjoint edits: fast-forward the base to the server state and replay
      // our edits on top; the debounced autosave pushes the combined delta.
      syncDebug('conflict: edits disjoint -> merging');
      const merged = mine ? applyDelta(theirs, mine) : theirs;
      headRef.current = opened.head;
      baseRef.current = theirs;
      dirtyRef.current = mine !== null;
      setConflict(null);
      showState(merged);
      await persistLocal();
    },
    [expireSession, verifyRemote, setConflict, showState, persistLocal]
  );

  // Encrypt, sign and push what changed since the synced base: a delta, or a
  // full snapshot on the first save, on compaction, or when forced.
  const runSave = useCallback(
    async (keepalive = false, forceSnapshot = false) => {
      const session = sessionRef.current;
      const current = dataRef.current;
      if (!session || !current || savingRef.current) return;
      savingRef.current = true;
      try {
        if (!remoteEnabled) {
          baseRef.current = current;
          dirtyRef.current = false;
          await persistLocal();
          return;
        }
        await persistLocal();
        // While the banner is up the user has to choose first.
        if (conflictRef.current && !forceSnapshot) return;

        const base = baseRef.current;
        const head = headRef.current;
        const delta: VaultDelta | null = base ? diffAppData(base, current) : null;
        let snapshot = forceSnapshot || !base || head.seq === 0;
        if (!snapshot && !delta) {
          baseRef.current = current;
          dirtyRef.current = false;
          await persistLocal();
          return;
        }
        if (!snapshot && delta) {
          const latest = latestSnapshotRef.current;
          snapshot =
            JSON.stringify(delta).length > JSON.stringify(current).length * SNAPSHOT_SIZE_SHARE ||
            head.seq - latest.seq > SNAPSHOT_DELTA_LIMIT ||
            Date.now() - latest.createdAt > SNAPSHOT_MAX_AGE_MS;
        }

        const entry = await sealEntry(
          session.keys,
          session.account.userId,
          head.seq + 1,
          snapshot ? 'snapshot' : 'delta',
          head.hash,
          snapshot ? current : delta
        );
        syncDebug(
          `save: pushing ${snapshot ? 'snapshot' : summarizeDelta(delta!)} on seq ${head.seq}`
        );
        const pushed = current;
        try {
          const newHead = await pushEntry(entry, keepalive);
          lastPullRef.current = Date.now();
          headRef.current = newHead;
          if (snapshot) latestSnapshotRef.current = { seq: newHead.seq, createdAt: Date.now() };
          baseRef.current = pushed;
          dirtyRef.current = dataRef.current !== pushed;
          setConflict(null);
          setSyncTrouble(null);
          await persistLocal();
        } catch (err) {
          if (err instanceof SyncConflictError) await resolveConflict(pushed, err.remote);
          else if (err instanceof SessionExpiredError) expireSession();
          else {
            syncDebug('save: push failed, retrying on the next save', err);
            setSyncTrouble({ pending: delta ? changeCount(delta) : 0, offline: err instanceof OfflineError });
          }
        }
      } catch (err) {
        // Encryption failure: keep the app usable in memory.
        syncDebug('save failed', err);
      } finally {
        savingRef.current = false;
      }
    },
    [remoteEnabled, persistLocal, resolveConflict, expireSession, setConflict]
  );

  // Autosave, debounced and paused while dragging a card: rapid intermediate
  // states (live cross-column preview, per-keystroke renames) collapse into a
  // single write once things settle.
  useEffect(() => {
    if (dragging) return;
    const timer = setTimeout(() => {
      void runSave();
    }, 600);
    return () => clearTimeout(timer);
  }, [data, dragging, runSave]);

  // While a push is failing: retry when the connection comes back, and every 30 s.
  useEffect(() => {
    if (!syncTrouble) return;
    const retry = () => void runSave();
    window.addEventListener('online', retry);
    const timer = setInterval(retry, SYNC_RETRY_MS);
    return () => {
      window.removeEventListener('online', retry);
      clearInterval(timer);
    };
  }, [syncTrouble, runSave]);

  const keepMine = useCallback(async () => {
    const current = conflictRef.current;
    if (!current) return;
    syncDebug(`conflict: keep mine — writing a snapshot on server seq ${current.head.seq}`);
    headRef.current = current.head;
    setConflict(null);
    await runSave(false, true);
  }, [runSave, setConflict]);

  const takeTheirs = useCallback(async () => {
    const current = conflictRef.current;
    if (!current?.theirs) return;
    syncDebug('conflict: load theirs — discarding local edits');
    await adoptState(current.theirs, current.head);
  }, [adoptState]);

  // Pull-on-focus: when the tab becomes visible, flush pending local edits and
  // pull only what changed on the server. Disjoint remote deltas merge right
  // in; diverging edits surface the conflict banner instead of clobbering.
  useEffect(() => {
    if (!remoteEnabled) return;
    const resync = async () => {
      if (document.visibilityState === 'hidden') {
        if (dirtyRef.current) void runSave(true);
        return;
      }
      // Returning to the tab fires both visibilitychange and focus.
      if (pullingRef.current || Date.now() - lastPullRef.current < PULL_MIN_INTERVAL_MS) return;
      pullingRef.current = true;
      try {
        await pull();
      } finally {
        pullingRef.current = false;
      }
    };
    const pull = async () => {
      if (!sessionRef.current || !dataRef.current || savingRef.current || dragging) return;
      if (conflictRef.current) return;
      if (dirtyRef.current) await runSave();
      if (savingRef.current || !sessionRef.current) return;
      let remote: RemoteState | null;
      try {
        remote = await fetchRemoteState(headRef.current.seq);
        lastPullRef.current = Date.now();
      } catch (err) {
        if (err instanceof SessionExpiredError) expireSession();
        return;
      }
      if (!remote) {
        if (headRef.current.seq > 0) {
          setConflict({ reason: 'rollback', head: EMPTY_HEAD, theirs: null });
        }
        return;
      }
      const head = headRef.current;
      if (remote.head.seq === head.seq && remote.head.hash === head.hash) return;
      if (dirtyRef.current) {
        await resolveConflict(dataRef.current!);
        return;
      }
      const opened = await verifyRemote(remote);
      if (opened) await adoptState(opened.state, opened.head);
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('focus', resync);
    return () => {
      document.removeEventListener('visibilitychange', resync);
      window.removeEventListener('focus', resync);
    };
  }, [remoteEnabled, dragging, runSave, resolveConflict, verifyRemote, adoptState, expireSession, setConflict]);

  /**
   * Opens an account's vault once its keys are unwrapped: local encrypted
   * cache first, then whatever the server has on top. `fresh` seeds a brand
   * new account.
   */
  const enterVault = useCallback(
    async (account: LocalAccount, keys: VaultKeys, fresh?: AppData) => {
      sessionRef.current = { account, keys };
      setUsername(account.username);
      setNotice(null);

      let head = EMPTY_HEAD;
      let latestSnapshot = { seq: 0, createdAt: 0 };
      let base: AppData | null = null;
      let current: AppData | null = null;
      const stored = loadState(account.userId);
      if (stored?.base) {
        try {
          base = await openLocal<AppData>(keys, account.userId, stored.base);
          current = stored.current
            ? await openLocal<AppData>(keys, account.userId, stored.current)
            : base;
          head = stored.head;
          latestSnapshot = stored.latestSnapshot;
        } catch {
          syncDebug('local cache unreadable with these keys; ignoring it');
          base = current = null;
        }
      } else if (stored?.current) {
        // Never synced (e.g. created offline): only unsynced edits exist.
        current = await openLocal<AppData>(keys, account.userId, stored.current).catch(() => null);
      }
      headRef.current = head;
      latestSnapshotRef.current = latestSnapshot;
      baseRef.current = base;

      let initial = current;
      let pendingConflict: ConflictInfo | null = null;
      let needsMerge = false;
      if (remoteEnabled) {
        let remote: RemoteState | null | undefined;
        try {
          remote = await fetchRemoteState(head.seq);
          lastPullRef.current = Date.now();
        } catch (err) {
          if (!(err instanceof OfflineError)) throw err;
          remote = undefined;
        }
        if (remote === undefined) {
          if (!initial) throw new OfflineNoDataError();
        } else if (remote === null) {
          if (head.seq > 0) pendingConflict = { reason: 'rollback', head: EMPTY_HEAD, theirs: null };
          if (!initial) initial = fresh ?? seed();
        } else {
          try {
            const opened = await openChain(
              keys,
              account.userId,
              head,
              base,
              remote.snapshot,
              remote.deltas,
              remote.head
            );
            latestSnapshotRef.current = remote.latestSnapshot;
            if (!initial || initial === base) {
              headRef.current = opened.head;
              baseRef.current = opened.state;
              initial = opened.state;
            } else if (opened.head.seq !== head.seq) {
              needsMerge = true; // unsynced local edits on an outdated base
            }
          } catch (err) {
            if (!initial) throw err;
            pendingConflict = {
              reason: err instanceof ChainBreakError ? 'rollback' : 'integrity',
              head: remote.head,
              theirs: null,
            };
          }
        }
      } else if (!initial) {
        initial = fresh ?? seed();
      }

      dirtyRef.current = initial !== baseRef.current;
      showState(initial);
      await persistLocal();
      if (pendingConflict?.reason === 'rollback') {
        const full = await loadFullRemote();
        pendingConflict = { ...pendingConflict, head: full?.head ?? pendingConflict.head, theirs: full?.state ?? null };
      }
      if (pendingConflict) setConflict(pendingConflict);
      if (needsMerge) await resolveConflict(initial!);
    },
    [remoteEnabled, showState, persistLocal, loadFullRemote, setConflict, resolveConflict]
  );

  /** Vault keys this device kept ("keep me signed in"), or null. */
  const resumeRemembered = useCallback(async (): Promise<Session | null> => {
    const remembered = await loadRememberedDevice();
    if (!remembered) return null;
    const account = loadAccount(remembered.username);
    if (!account || account.userId !== remembered.userId) {
      await clearRememberedDevice();
      return null;
    }
    try {
      const share = remoteEnabled ? (await resumeSession()).share : '';
      const keys = await openDeviceKeys(remembered.deviceKey, share, account.userId, remembered.sealed);
      saveCachedKeys({
        userId: account.userId,
        username: account.username,
        keys: await exportVaultKeys(keys),
      });
      return { account, keys };
    } catch (err) {
      // Offline: the share is unavailable, but the stored keys stay valid.
      if (err instanceof OfflineError) {
        setNotice("Can't reach the server to keep you signed in. Enter your password to open your tasks.");
        return null;
      }
      syncDebug(`kept keys unusable (${String(err)}); forgetting them`);
      await clearRememberedDevice();
      if (err instanceof SessionExpiredError) expireSession();
      return null;
    }
  }, [remoteEnabled, expireSession]);

  // Boot: silently reopen the vault from the per-tab key cache, or from the
  // keys this device kept, when possible.
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    purgeObsoleteStorage();
    (async () => {
      const cached = loadCachedKeys();
      const cachedAccount = cached ? loadAccount(cached.username) : null;
      let session: Session | null = null;
      if (cached && cachedAccount && cachedAccount.userId === cached.userId) {
        const keys = await importVaultKeys(cached.keys).catch(() => null);
        if (keys) session = { account: cachedAccount, keys };
      }
      session ??= await resumeRemembered();
      if (session) {
        try {
          await enterVault(session.account, session.keys);
        } catch (err) {
          lock();
          if (err instanceof SessionExpiredError) expireSession();
          else setError(authErrorMessage(err));
        }
      }
      setBooting(false);
    })();
  }, [enterVault, lock, expireSession, resumeRemembered]);

  const remember = useCallback(
    async (account: LocalAccount, keys: VaultKeys, keepSignedIn: boolean) => {
      saveAccount(account);
      saveCachedKeys({
        userId: account.userId,
        username: account.username,
        keys: await exportVaultKeys(keys),
      });
      saveKeepSignedIn(keepSignedIn);
      if (!keepSignedIn) {
        await clearRememberedDevice();
        return;
      }
      try {
        // Ties the kept keys to the session that was just opened.
        const share = remoteEnabled ? (await resumeSession()).share : '';
        const deviceKey = await newDeviceKey();
        await saveRememberedDevice({
          userId: account.userId,
          username: account.username,
          deviceKey,
          sealed: await sealDeviceKeys(deviceKey, share, account.userId, keys),
        });
      } catch (err) {
        // E.g. an offline sign-in: no session, so nothing to tie the keys to.
        syncDebug(`could not keep this device signed in: ${String(err)}`);
        await clearRememberedDevice();
      }
    },
    [remoteEnabled]
  );

  const handleSignIn = useCallback(
    async (rawUsername: string, password: string, keepSignedIn: boolean) => {
      const name = normalizeUsername(rawUsername);
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const local = loadAccount(name);
        let account: LocalAccount;
        let keys: VaultKeys;
        const unlockLocally = async () => {
          if (!local) throw new WrongPasswordError();
          const secrets = await deriveAccountSecrets(password, local.salt, local.iterations);
          keys = await unwrapVaultKeys(secrets.kek, local.keyBundle);
          account = local;
        };
        if (remoteEnabled) {
          try {
            const params = await fetchKdfParams(name);
            const secrets = await deriveAccountSecrets(password, params.salt, params.iterations);
            account = await login(name, secrets.authKey);
            keys = await unwrapVaultKeys(secrets.kek, account.keyBundle);
          } catch (err) {
            // Offline: unlock with this device's copy of the key bundle.
            if (!(err instanceof OfflineError) || !local) throw err;
            await unlockLocally();
          }
        } else {
          await unlockLocally();
        }
        await remember(account!, keys!, keepSignedIn);
        await enterVault(account!, keys!);
      } catch (err) {
        reset();
        setError(authErrorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [remoteEnabled, remember, enterVault, reset]
  );

  const handleSignUp = useCallback(
    async (rawUsername: string, password: string, inviteCode: string, keepSignedIn: boolean) => {
      const name = normalizeUsername(rawUsername);
      setError(null);
      setNotice(null);
      if (!isValidUsername(name)) {
        setError(authErrorMessage(new ApiError(400, 'invalid_username')));
        return;
      }
      if (!remoteEnabled && loadAccount(name)) {
        setError(authErrorMessage(new ApiError(409, 'username_taken')));
        return;
      }
      setBusy(true);
      try {
        const salt = newSalt();
        const secrets = await deriveAccountSecrets(password, salt, KDF_ITERATIONS);
        const keys = await generateVaultKeys();
        const keyBundle = await wrapVaultKeys(secrets.kek, keys);
        const userId = remoteEnabled
          ? (
              await signup({
                username: name,
                inviteCode,
                salt,
                iterations: KDF_ITERATIONS,
                authKey: secrets.authKey,
                keyBundle,
                signPublicKey: keys.signPublicKey,
              })
            ).userId
          : crypto.randomUUID();
        const account: LocalAccount = {
          userId,
          username: name,
          salt,
          iterations: KDF_ITERATIONS,
          keyBundle,
          signPublicKey: keys.signPublicKey,
        };
        await remember(account, keys, keepSignedIn);
        await enterVault(account, keys, seed());
      } catch (err) {
        reset();
        setError(authErrorMessage(err));
      } finally {
        setBusy(false);
      }
    },
    [remoteEnabled, remember, enterVault, reset]
  );

  /** Checks a password against the account and returns its auth key. */
  const verifyPassword = useCallback(async (password: string) => {
    const session = sessionRef.current;
    if (!session) throw new Error('Locked');
    const { account } = session;
    const secrets = await deriveAccountSecrets(password, account.salt, account.iterations);
    await unwrapVaultKeys(secrets.kek, account.keyBundle); // throws WrongPasswordError
    return secrets.authKey;
  }, []);

  const handleChangePassword = useCallback(
    async (current: string, next: string) => {
      const session = sessionRef.current;
      if (!session) throw new Error('Locked');
      const authKey = await verifyPassword(current);
      const salt = newSalt();
      const secrets = await deriveAccountSecrets(next, salt, KDF_ITERATIONS);
      const keyBundle = await wrapVaultKeys(secrets.kek, session.keys);
      let updated: LocalAccount = { ...session.account, salt, iterations: KDF_ITERATIONS, keyBundle };
      if (remoteEnabled) {
        try {
          updated = await changePassword({
            authKey,
            newAuthKey: secrets.authKey,
            salt,
            iterations: KDF_ITERATIONS,
            keyBundle,
          });
        } catch (err) {
          if (err instanceof ApiError && err.code === 'invalid_credentials') {
            throw new WrongPasswordError();
          }
          if (err instanceof SessionExpiredError) expireSession();
          throw err;
        }
      }
      sessionRef.current = { account: updated, keys: session.keys };
      saveAccount(updated);
    },
    [remoteEnabled, verifyPassword, expireSession]
  );

  const handleSignOut = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    if (dirtyRef.current) await runSave();
    if (
      dirtyRef.current &&
      !window.confirm('Some changes have not reached the server yet and will be lost. Sign out anyway?')
    ) {
      return;
    }
    await logout().catch(() => undefined);
    removeAccount(session.account);
    lock();
    setGateMode('signin');
  }, [runSave, lock]);

  const handleDeleteAccount = useCallback(
    async (password: string) => {
      const session = sessionRef.current;
      if (!session) return;
      const authKey = await verifyPassword(password);
      if (remoteEnabled) {
        try {
          await deleteAccount(authKey);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'invalid_credentials') {
            throw new WrongPasswordError();
          }
          throw err;
        }
      }
      removeAccount(session.account);
      lock();
      setGateMode(hasAnyAccount() || remoteEnabled ? 'signin' : 'signup');
      setNotice('The account and all of its data were deleted.');
    },
    [remoteEnabled, verifyPassword, lock]
  );

  const loadHistory = useCallback(async (before?: number) => {
    const session = sessionRef.current;
    if (!session) throw new Error('Locked');
    const { entries, oldestSeq } = await fetchHistory(before);
    const rows: HistoryRow[] = [];
    for (const item of entries) {
      let description = item.kind === 'snapshot' ? 'Full save' : 'Change';
      let verified = true;
      if (item.entry) {
        try {
          const payload = await openEntry<unknown>(session.keys, session.account.userId, item.entry);
          description =
            item.kind === 'snapshot'
              ? describeSnapshot(payload as AppData)
              : describeDelta(payload as VaultDelta);
        } catch {
          verified = false;
          description = 'Failed integrity check';
        }
      }
      rows.push({ seq: item.seq, createdAt: item.createdAt, description, verified });
    }
    const last = entries.at(-1);
    return { rows, more: last !== undefined && oldestSeq !== null && last.seq > oldestSeq };
  }, []);

  const loadVersion = useCallback(async (seq: number) => {
    const session = sessionRef.current;
    if (!session) throw new Error('Locked');
    const { snapshot, deltas } = await fetchStateAt(seq);
    const { state, head } = await openChain(
      session.keys,
      session.account.userId,
      EMPTY_HEAD,
      null,
      snapshot,
      deltas
    );
    if (head.seq !== seq) throw new ChainBreakError(`expected seq ${seq}, got ${head.seq}`);
    return state;
  }, []);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  if (booting) {
    return (
      <div className="gate">
        <span className="sidebar__logo gate__logo">S</span>
      </div>
    );
  }

  if (!data) {
    return (
      <VaultGate
        mode={gateMode}
        onModeChange={(mode) => {
          setGateMode(mode);
          setError(null);
        }}
        busy={busy}
        error={error}
        notice={notice}
        initialUsername={lastUsername()}
        remoteEnabled={remoteEnabled}
        initialKeepSignedIn={loadKeepSignedIn()}
        onSignIn={(u, p, keep) => void handleSignIn(u, p, keep)}
        onSignUp={(u, p, invite, keep) => void handleSignUp(u, p, invite, keep)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <Workspace
      data={data}
      setData={(updater) => {
        dirtyRef.current = true;
        setData(updater);
      }}
      theme={theme}
      onToggleTheme={toggleTheme}
      account={{
        username,
        synced: remoteEnabled,
        onLock: lock,
        onSignOut: () => void handleSignOut(),
        onChangePassword: handleChangePassword,
        onDeleteAccount: handleDeleteAccount,
      }}
      history={remoteEnabled ? { load: loadHistory, loadVersion } : null}
      onDraggingChange={setDragging}
      conflict={conflict}
      onConflictKeepMine={() => void keepMine()}
      onConflictTakeTheirs={() => void takeTheirs()}
      syncTrouble={syncTrouble}
      onRetrySync={() => void runSave()}
    />
  );
}
