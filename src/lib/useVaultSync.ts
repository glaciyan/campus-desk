import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppData } from '../types';
import { t } from '../i18n';
import { seed } from '../seed';
import { EMPTY_HEAD, type ChainHead } from '../../shared/protocol';
import { openEntry, openLocal, sealEntry, sealLocal, type VaultKeys } from './crypto';
import { loadState, saveState, type LocalAccount } from './vault';
import {
  fetchHistory,
  fetchRemoteState,
  fetchStateAt,
  OfflineError,
  pushEntry,
  SessionExpiredError,
  SyncConflictError,
  type RemoteState,
} from './remote';
import { ChainBreakError, openChain } from './chain';
import {
  applyDelta,
  changeCount,
  describeDelta,
  describeSnapshot,
  diffAppData,
  overlaps,
  summarizeDelta,
  type VaultDelta,
} from './sync';
import { syncDebug } from './debug';
import type { ConflictInfo, HistoryRow } from '../components/Workspace';
import type { SyncState } from '../jobs';

// A delta is replaced by a full snapshot when it grows to this share of the
// whole payload, when this many deltas piled up since the last snapshot, or
// when the last snapshot is older than a day (snapshots are the restore
// points of the version history).
const SNAPSHOT_SIZE_SHARE = 0.5;
const SNAPSHOT_DELTA_LIMIT = 100;
const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Autosave waits this long after the last edit. */
const AUTOSAVE_DEBOUNCE_MS = 600;
/** While pushes fail (sync status in the island), retry this often. */
const SYNC_RETRY_MS = 30_000;
/**
 * Focusing the tab pulls only if we last heard the server's head longer ago
 * than this (a pull, or a push it accepted), so switching windows back and
 * forth costs at most one request.
 */
const PULL_MIN_INTERVAL_MS = 15_000;

export interface Session {
  account: LocalAccount;
  keys: VaultKeys;
}

/** No local copy and no server to download one from. */
export class OfflineNoDataError extends Error {}

/**
 * The vault's sync core: the open session, the encrypted local cache, autosave,
 * pull-on-focus and conflict handling (see AGENTS.md "Concurrency"). App owns
 * the accounts and passwords around it; `onSessionExpired` is how a 401 gets there.
 */
export function useVaultSync({ remoteEnabled, onSessionExpired }: { remoteEnabled: boolean; onSessionExpired: () => void }) {
  const [data, setData] = useState<AppData | null>(null);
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
  /** Latest `onSessionExpired`: the hook is declared before the callbacks that close the vault. */
  const expiredRef = useRef(onSessionExpired);
  expiredRef.current = onSessionExpired;
  const expireSession = useCallback(() => expiredRef.current(), []);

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
  const closeVault = useCallback(() => {
    sessionRef.current = null;
    baseRef.current = null;
    headRef.current = EMPTY_HEAD;
    lastPullRef.current = 0;
    dirtyRef.current = false;
    showState(null);
    setConflict(null);
  }, [showState, setConflict]);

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
          `save: pushing ${snapshot || !delta ? 'snapshot' : summarizeDelta(delta)} on seq ${head.seq}`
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
    }, AUTOSAVE_DEBOUNCE_MS);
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
        await resolveConflict(dataRef.current);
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
      if (needsMerge && initial) await resolveConflict(initial);
    },
    [remoteEnabled, showState, persistLocal, loadFullRemote, setConflict, resolveConflict]
  );

  const loadHistory = useCallback(async (before?: number) => {
    const session = sessionRef.current;
    if (!session) throw new Error('Locked');
    const { entries, oldestSeq } = await fetchHistory(before);
    const rows: HistoryRow[] = [];
    for (const item of entries) {
      let description = item.kind === 'snapshot' ? t('history.fullSaveShort') : t('history.change');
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
          description = t('history.failed');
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

  /** Like `setData`, and marks the vault as having edits the server has not taken. */
  const editData: Dispatch<SetStateAction<AppData | null>> = (updater) => {
    dirtyRef.current = true;
    setData(updater);
  };

  return {
    data,
    setData: editData,
    setDragging,
    conflict,
    syncTrouble,
    sessionRef,
    hasUnsynced: () => dirtyRef.current,
    enterVault,
    closeVault,
    runSave,
    keepMine,
    takeTheirs,
    loadHistory,
    loadVersion,
  };
}
