import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppData } from '../types';
import { t } from '../i18n';
import { seed } from '../seed';
import { EMPTY_HEAD, type ChainHead } from '../../shared/protocol';
import { openEntry, openLocal, sealEntry, sealLocal, type VaultKeys } from './crypto';
import { loadAccount, loadState, saveState, type LocalAccount } from './vault';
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
  clashingNames,
  describeDelta,
  describeSnapshot,
  diffAppData,
  isNoteTyping,
  overlaps,
  summarizeDelta,
  type VaultDelta,
} from './sync';
import { syncDebug } from './debug';
import { onFlushRequest } from './saveBeat';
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
/** Typing in a note is pushed this long after the last edit (each push carries the whole note). */
const NOTE_DEBOUNCE_MS = 3000;
/** Edits that never pause: the local cache and the server still get them this often. */
const LOCAL_MAX_WAIT_MS = 2000;
const PUSH_MAX_WAIT_MS = 30_000;
/** Browsers refuse keepalive requests with a body over 64 KiB; larger saves go as normal ones. */
const KEEPALIVE_MAX_CHARS = 60_000;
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
  /** The running save, and the one that follows it when edits were made meanwhile. */
  const runningRef = useRef<Promise<void> | null>(null);
  const queuedRef = useRef<{ done: Promise<void>; keepalive: boolean; forceSnapshot: boolean } | null>(null);
  /** Counts vault closings, so a save that outlives its session leaves the next one alone. */
  const epochRef = useRef(0);
  /** Order of local cache writes: sealing is async, an older state must not land last. */
  const persistRef = useRef({ started: 0, written: 0 });
  /** When the oldest edit missing from the local cache / from a push was made (0 = none). */
  const unstoredSinceRef = useRef(0);
  const unpushedSinceRef = useRef(0);
  const pullingRef = useRef(false);
  /** When we last saw the server's head (pull or accepted push); see PULL_MIN_INTERVAL_MS. */
  const lastPullRef = useRef(0);
  const conflictRef = useRef<ConflictInfo | null>(null);
  /** Latest `onSessionExpired`: the hook is declared before the callbacks that close the vault. */
  const expiredRef = useRef(onSessionExpired);
  expiredRef.current = onSessionExpired;
  const expireSession = useCallback(() => expiredRef.current(), []);

  const setConflict = useCallback((value: ConflictInfo | null) => {
    conflictRef.current = value;
    setConflictState(value);
  }, []);

  // `dataRef` is the truth and is set with every state change, not on render,
  // so a save asked for right after an edit includes it.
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
    const head = headRef.current;
    const latestSnapshot = latestSnapshotRef.current;
    const order = ++persistRef.current.started;
    unstoredSinceRef.current = 0;
    const sealedBase = base ? await sealLocal(keys, account.userId, base) : null;
    const sealedCurrent = current && current !== base ? await sealLocal(keys, account.userId, current) : null;
    // A newer state was stored meanwhile, or the account was removed from this device.
    if (order < persistRef.current.written || !loadAccount(account.username)) return;
    persistRef.current.written = order;
    saveState(account.userId, { head, latestSnapshot, base: sealedBase, current: sealedCurrent });
  }, []);

  /** Closes the vault in this tab. */
  const closeVault = useCallback(() => {
    // Edits the autosave had not reached yet (it reads the state before its first await).
    if (dirtyRef.current && dataRef.current) void persistLocal();
    epochRef.current++;
    queuedRef.current = null;
    sessionRef.current = null;
    baseRef.current = null;
    headRef.current = EMPTY_HEAD;
    lastPullRef.current = 0;
    dirtyRef.current = false;
    showState(null);
    setConflict(null);
  }, [persistLocal, showState, setConflict]);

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
      // Edits made while we asked the server count too.
      const local = dataRef.current ?? localState;
      // The server already has exactly this (our own push whose answer was lost).
      if (!diffAppData(theirs, local)) {
        await adoptState(theirs, opened.head);
        return;
      }
      const mine = diffAppData(base, local);
      const server = diffAppData(base, theirs);
      if (overlaps(mine, server ? [server] : [])) {
        syncDebug(
          'conflict: edits overlap ->',
          `mine ${mine ? summarizeDelta(mine) : '(none)'},`,
          `server ${server ? summarizeDelta(server) : '(none)'}`
        );
        setConflict({ reason: 'overlap', head: opened.head, theirs, names: clashingNames(mine, server, local, theirs, base) });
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
    [expireSession, verifyRemote, adoptState, setConflict, showState, persistLocal]
  );

  // Encrypt, sign and push what changed since the synced base: a delta, or a
  // full snapshot on the first save, on compaction, or when forced.
  const saveNow = useCallback(
    async (keepalive: boolean, forceSnapshot: boolean) => {
      const session = sessionRef.current;
      const current = dataRef.current;
      if (!session || !current) return;
      const epoch = epochRef.current;
      savingRef.current = true;
      unpushedSinceRef.current = 0;
      try {
        if (!remoteEnabled) {
          baseRef.current = current;
          dirtyRef.current = false;
          await persistLocal();
          return;
        }
        await persistLocal();
        if (epoch !== epochRef.current) return;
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
          const newHead = await pushEntry(entry, keepalive && entry.ciphertext.length < KEEPALIVE_MAX_CHARS);
          if (epoch !== epochRef.current) return; // locked meanwhile; the next unlock pulls this entry
          lastPullRef.current = Date.now();
          headRef.current = newHead;
          if (snapshot) latestSnapshotRef.current = { seq: newHead.seq, createdAt: Date.now() };
          baseRef.current = pushed;
          dirtyRef.current = dataRef.current !== pushed;
          if (!dirtyRef.current) unpushedSinceRef.current = 0;
          setConflict(null);
          setSyncTrouble(null);
          await persistLocal();
        } catch (err) {
          if (epoch !== epochRef.current) return;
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

  /** Saves now, or right after the save that is already running. */
  const runSave = useCallback(
    (keepalive = false, forceSnapshot = false): Promise<void> => {
      const start = (k: boolean, f: boolean) => {
        const run = saveNow(k, f).finally(() => {
          if (runningRef.current === run) runningRef.current = null;
        });
        runningRef.current = run;
        return run;
      };
      if (!runningRef.current) return start(keepalive, forceSnapshot);
      if (queuedRef.current) {
        queuedRef.current.keepalive ||= keepalive;
        queuedRef.current.forceSnapshot ||= forceSnapshot;
        return queuedRef.current.done;
      }
      const queued = { done: Promise.resolve(), keepalive, forceSnapshot };
      queued.done = runningRef.current.then(() => {
        if (queuedRef.current !== queued) return; // the vault was closed
        queuedRef.current = null;
        return start(queued.keepalive, queued.forceSnapshot);
      });
      queuedRef.current = queued;
      return queued.done;
    },
    [saveNow]
  );

  // Autosave, debounced and paused while dragging a card: rapid intermediate
  // states (live cross-column preview, per-keystroke renames) collapse into a
  // single write once things settle. Typing in a note is stored locally on this
  // beat and pushed on a slower one; edits without a pause do not wait forever.
  useEffect(() => {
    if (dragging) return;
    const edited = Date.now();
    unstoredSinceRef.current ||= edited;
    unpushedSinceRef.current = dirtyRef.current ? unpushedSinceRef.current || edited : 0;
    let timer = 0;
    const push = () => {
      if (dirtyRef.current) void runSave();
    };
    const beat = () => {
      const idle = Date.now() - edited >= AUTOSAVE_DEBOUNCE_MS;
      const base = baseRef.current;
      const current = dataRef.current;
      const left = (unpushedSinceRef.current || edited) + PUSH_MAX_WAIT_MS - Date.now();
      const delta = remoteEnabled && left > 0 && base && current ? diffAppData(base, current) : null;
      const typing = base !== null && delta !== null && isNoteTyping(base, delta);
      if (left <= 0 || (idle && !typing)) {
        void runSave();
        return;
      }
      void persistLocal();
      const debounce = typing ? NOTE_DEBOUNCE_MS : AUTOSAVE_DEBOUNCE_MS;
      timer = window.setTimeout(push, Math.max(0, Math.min(edited + debounce - Date.now(), left)));
    };
    const storeIn = unstoredSinceRef.current + LOCAL_MAX_WAIT_MS - edited;
    timer = window.setTimeout(beat, Math.max(0, Math.min(AUTOSAVE_DEBOUNCE_MS, storeIn)));
    return () => clearTimeout(timer);
  }, [data, dragging, remoteEnabled, runSave, persistLocal]);

  // Saves pending edits at once when a note is left, and when the tab is hidden
  // or closed (the request then outlives the page).
  useEffect(() => {
    const flush = (keepalive: boolean) => {
      if (dirtyRef.current && !dragging) void runSave(keepalive);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush(true);
    };
    const onPageHide = () => flush(true);
    const stopListening = onFlushRequest(() => flush(false));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      stopListening();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [dragging, runSave]);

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

  // Pull-on-focus: when the tab becomes visible, push pending local edits and
  // pull only what changed on the server. Disjoint remote deltas merge right
  // in; diverging edits surface the conflict banner instead of clobbering.
  useEffect(() => {
    if (!remoteEnabled) return;
    const resync = async () => {
      if (document.visibilityState === 'hidden') return;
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
      const asked = headRef.current;
      let remote: RemoteState | null;
      try {
        remote = await fetchRemoteState(asked.seq);
        lastPullRef.current = Date.now();
      } catch (err) {
        if (err instanceof SessionExpiredError) expireSession();
        return;
      }
      // A save moved on while we asked: this answer is outdated (a 409 tells us what is missing).
      if (savingRef.current || headRef.current !== asked) return;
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
      if (!opened || savingRef.current || headRef.current !== asked || !sessionRef.current) return;
      // Typed while the answer was verified.
      if (dirtyRef.current && dataRef.current) await resolveConflict(dataRef.current, remote);
      else await adoptState(opened.state, opened.head);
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
    const next = typeof updater === 'function' ? updater(dataRef.current) : updater;
    if (next === dataRef.current) return;
    dirtyRef.current = true;
    showState(next);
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
