import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from './types';
import { seed } from './seed';
import {
  createVault,
  decryptJson,
  decryptVault,
  encryptData,
  encryptJson,
  exportKey,
  importCachedKey,
  unlockVault,
  WrongPasswordError,
} from './lib/crypto';
import {
  clearLegacyData,
  loadLegacyData,
  loadVault,
  saveVault,
  type StoredVault,
} from './lib/vault';
import { clearCachedKey, loadCachedKey, saveCachedKey } from './lib/keycache';
import {
  fetchRemoteState,
  isRemoteConfigured,
  pushRemoteDelta,
  pushRemoteSnapshot,
  snapshotToVault,
  SnapshotRequiredError,
  SyncConflictError,
  type RemoteState,
} from './lib/remote';
import { applyDelta, applyDeltas, diffAppData, overlaps, summarizeDelta, type VaultDelta } from './lib/sync';
import { syncDebug } from './lib/debug';
import Workspace from './components/Workspace';
import VaultGate from './components/VaultGate';

// A delta is replaced by a full snapshot when it grows to this share of the
// whole payload, or when this many deltas piled up since the last snapshot.
const SNAPSHOT_SIZE_SHARE = 0.5;
const SNAPSHOT_DELTA_LIMIT = 100;

type Theme = 'light' | 'dark';
const THEME_KEY = 'study-kanban.theme';

function initialTheme(): Theme {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const remoteEnabled = isRemoteConfigured();

  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const [hasVault, setHasVault] = useState(false);
  const [hasLegacyData] = useState(() => loadLegacyData() !== null);
  const [data, setData] = useState<AppData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [dragging, setDragging] = useState(false);
  // Raised when local edits collide with server edits on the same entities.
  // `theirs` is the decrypted server state; null means it could not be
  // decrypted here (the vault was re-keyed elsewhere, e.g. password change).
  const [conflict, setConflict] = useState<{ revision: number; theirs: AppData | null } | null>(
    null
  );

  const keyRef = useRef<CryptoKey | null>(null);
  const metaRef = useRef<{ salt: string; iterations: number } | null>(null);
  // Server revision the locally applied state is based on.
  const versionRef = useRef(0);
  // Revision of the snapshot currently stored on the server (compaction info).
  const snapshotSeqRef = useRef(0);
  // The local state as of versionRef — the base every delta is diffed against.
  const baseRef = useRef<AppData | null>(null);
  const dataRef = useRef<AppData | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  // Remote updates fetched at boot but not applied yet; they need the key,
  // which only exists after unlock or a cached-key silent unlock.
  const pendingRemoteRef = useRef<RemoteState | null>(null);

  dataRef.current = data;

  // Keeps the local encrypted cache a full snapshot of the current state, so
  // the app keeps working offline regardless of the delta protocol.
  const persistLocal = useCallback(async (state: AppData, revision: number) => {
    const key = keyRef.current;
    const meta = metaRef.current;
    if (!key || !meta) return;
    const vault = await encryptData(key, state, meta.salt, meta.iterations);
    saveVault(vault, revision);
  }, []);

  // Applies updates fetched at boot on top of the just-decrypted local state.
  const applyPending = useCallback(
    async (decrypted: AppData) => {
      const remote = pendingRemoteRef.current;
      const key = keyRef.current;
      if (!remote || !key) {
        baseRef.current = decrypted;
        setData(decrypted);
        return;
      }
      pendingRemoteRef.current = null;
      try {
        const deltas: VaultDelta[] = [];
        for (const d of remote.deltas) {
          deltas.push(JSON.parse(await decryptJson(d, key)) as VaultDelta);
        }
        syncDebug(
          `applied ${deltas.length} pending delta(s): ${deltas.map(summarizeDelta).join(' | ')}`,
          `revision -> ${remote.revision}`
        );
        const state = applyDeltas(decrypted, deltas);
        versionRef.current = remote.revision;
        snapshotSeqRef.current = remote.snapshotSeq;
        baseRef.current = state;
        dirtyRef.current = false;
        setData(state);
        await persistLocal(state, remote.revision);
      } catch {
        syncDebug('pending server deltas failed to decrypt with this key; keeping local state');
        // The server state does not decrypt with this key (re-keyed
        // elsewhere): keep the local state; the next resync retries.
        baseRef.current = decrypted;
        setData(decrypted);
      }
    },
    [persistLocal]
  );

  // Adopts a decrypted server state as the current, synced state.
  const adoptState = useCallback(
    async (state: AppData, revision: number) => {
      syncDebug(`adopted server state (${state.tasks.length} tasks) at revision ${revision}`);
      versionRef.current = revision;
      baseRef.current = state;
      dirtyRef.current = false;
      setConflict(null);
      setData(state);
      await persistLocal(state, revision);
    },
    [persistLocal]
  );

  // Rebuilds the full server state: its snapshot (when we are behind it)
  // plus every delta since our revision.
  const decryptRemoteState = useCallback(async (state: RemoteState, key: CryptoKey) => {
    let base: AppData;
    if (state.snapshot) {
      syncDebug(`pull: decrypting snapshot at seq ${state.snapshot.seq}`);
      const vault = snapshotToVault(state, state.snapshot);
      metaRef.current = { salt: vault.salt, iterations: vault.iterations };
      base = await decryptVault(vault, key);
    } else {
      const localBase = baseRef.current;
      if (!localBase) throw new WrongPasswordError();
      base = localBase;
    }
    const deltas: VaultDelta[] = [];
    for (const d of state.deltas) {
      deltas.push(JSON.parse(await decryptJson(d, key)) as VaultDelta);
    }
    if (deltas.length) {
      syncDebug(`pull: applied ${deltas.length} delta(s): ${deltas.map(summarizeDelta).join(' | ')}`);
    }
    return applyDeltas(base, deltas);
  }, []);

  // The server moved past our revision. Fetch what we missed and either merge
  // automatically (disjoint edits) or raise the banner when both sides
  // touched the same entities — never silently drop either side.
  const resolveConflict = useCallback(
    async (localState: AppData) => {
      const key = keyRef.current;
      const base = baseRef.current;
      if (!key || !base) return;
      let remote: RemoteState | null;
      try {
        remote = await fetchRemoteState(versionRef.current);
      } catch {
        syncDebug('conflict handling: server unreachable; retry on next save');
        return; // Server unreachable; the next save retries the push.
      }
      if (!remote) {
        syncDebug('conflict handling: server has no vault row; next save recreates it');
        // The server lost its vault row; the next save recreates it at rev 0.
        versionRef.current = 0;
        snapshotSeqRef.current = 0;
        return;
      }
      let theirs: AppData;
      try {
        theirs = await decryptRemoteState(remote, key);
      } catch {
        syncDebug('conflict handling: server state undecryptable with this key; raising banner');
        // The server state does not decrypt with this key (password changed
        // elsewhere). Keep local state and let the user decide.
        setConflict({ revision: remote.revision, theirs: null });
        return;
      }
      snapshotSeqRef.current = remote.snapshotSeq;
      const mine = diffAppData(base, localState);
      const server = diffAppData(base, theirs);
      if (overlaps(mine, server ? [server] : [])) {
        syncDebug(
          'conflict handling: edits overlap ->',
          `mine ${mine ? summarizeDelta(mine) : '(none)'},`,
          `server ${server ? summarizeDelta(server) : '(none)'}; raising banner`
        );
        setConflict({ revision: remote.revision, theirs });
        return;
      }
      // Disjoint edits: fast-forward the base to the server state and replay
      // our edits on top; the debounced autosave pushes the combined delta.
      syncDebug(
        'conflict handling: edits disjoint -> merging,',
        `server ${server ? summarizeDelta(server) : '(no changes)'},`,
        `keeping ${mine ? summarizeDelta(mine) : '(no local edits)'}`
      );
      const merged = mine ? applyDelta(theirs, mine) : theirs;
      versionRef.current = remote.revision;
      baseRef.current = theirs;
      dirtyRef.current = mine !== null;
      setConflict(null);
      setData(merged);
      await persistLocal(merged, remote.revision);
    },
    [decryptRemoteState, persistLocal]
  );

  // Encrypt and persist the current data. Only the entities that changed
  // since the last synced state are pushed; a full snapshot goes out on the
  // first save, on compaction, or when a delta would be nearly as big.
  const runSave = useCallback(
    async (keepalive = false, forceSnapshot = false) => {
      const key = keyRef.current;
      const meta = metaRef.current;
      const current = dataRef.current;
      if (!key || !meta || !current || savingRef.current) return;
      savingRef.current = true;
      try {
        // The local cache stays a full encrypted snapshot of the state.
        const vault = await encryptData(key, current, meta.salt, meta.iterations);
        saveVault(vault, versionRef.current);

        if (!remoteEnabled) return;

        let delta: VaultDelta | null = baseRef.current
          ? diffAppData(baseRef.current, current)
          : { snapshot: current };
        if (forceSnapshot) {
          delta = { snapshot: current };
        } else if (delta && !delta.snapshot) {
          const deltaBytes = JSON.stringify(delta).length;
          const fullBytes = JSON.stringify(current).length;
          const sinceSnapshot = versionRef.current - snapshotSeqRef.current;
          if (
            deltaBytes > fullBytes * SNAPSHOT_SIZE_SHARE ||
            sinceSnapshot > SNAPSHOT_DELTA_LIMIT
          ) {
            delta = { snapshot: current };
          }
        }
        if (!delta) {
          // Content matches the synced base; the local cache is already saved.
          syncDebug(`save: content matches base revision ${versionRef.current}; nothing to push`);
          baseRef.current = current;
          dirtyRef.current = false;
          return;
        }

        syncDebug(
          `save: pushing ${summarizeDelta(delta)}`,
          `(plaintext ${JSON.stringify(delta).length}b, base revision ${versionRef.current})`
        );
        const pushed = current;
        const settle = (revision: number, snapshot: boolean) => {
          versionRef.current = revision;
          if (snapshot) snapshotSeqRef.current = revision;
          baseRef.current = pushed;
          dirtyRef.current = dataRef.current !== pushed;
          saveVault(vault, revision);
          setConflict(null);
        };
        try {
          const revision = delta.snapshot
            ? await pushRemoteSnapshot(vault, versionRef.current, keepalive)
            : await pushRemoteDelta(await encryptJson(key, delta), versionRef.current, keepalive);
          syncDebug(`save: synced, revision ${versionRef.current} -> ${revision}`);
          settle(revision, Boolean(delta.snapshot));
        } catch (err) {
          if (err instanceof SyncConflictError) {
            await resolveConflict(pushed);
          } else if (err instanceof SnapshotRequiredError) {
            // The server has no vault row (fresh or reset): a delta has
            // nothing to apply to, so establish our state as the snapshot.
            syncDebug('save: server has no base state; pushing full snapshot instead');
            const revision = await pushRemoteSnapshot(vault, 0, keepalive);
            settle(revision, true);
          }
          // Other failures: the local cache saved above keeps the data;
          // the next save retries the push.
        }
      } catch {
        // Encryption failure: keep the app usable in memory.
      } finally {
        savingRef.current = false;
      }
    },
    [remoteEnabled, persistLocal, resolveConflict]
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
  }, [data, dragging, remoteEnabled, runSave]);

  const keepMine = useCallback(async () => {
    if (!conflict) return;
    syncDebug(`conflict: keep mine — overwriting server at revision ${conflict.revision}`);
    // Overwrite the server, basing the write on its current revision.
    versionRef.current = conflict.revision;
    setConflict(null);
    await runSave(false, true);
  }, [conflict, runSave]);

  const takeTheirs = useCallback(async () => {
    if (!conflict?.theirs) return;
    syncDebug('conflict: load theirs — discarding local edits');
    await adoptState(conflict.theirs, conflict.revision);
  }, [conflict, adoptState]);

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
      if (!keyRef.current || !dataRef.current || savingRef.current || dragging) return;
      try {
        if (dirtyRef.current) await runSave();
      } catch {
        return;
      }
      if (savingRef.current) return;
      let remote: RemoteState | null;
      try {
        remote = await fetchRemoteState(versionRef.current);
      } catch {
        return;
      }
      if (!remote || remote.revision === versionRef.current) return;
      const key = keyRef.current;
      if (!key) return;
      if (dirtyRef.current) {
        await resolveConflict(dataRef.current);
        return;
      }
      try {
        const theirs = await decryptRemoteState(remote, key);
        await adoptState(theirs, remote.revision);
      } catch {
        // Server state undecryptable with this key: keep local state.
      }
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('focus', resync);
    return () => {
      document.removeEventListener('visibilitychange', resync);
      window.removeEventListener('focus', resync);
    };
  }, [remoteEnabled, dragging, runSave, resolveConflict, decryptRemoteState, adoptState]);

  // Boot: resolve the vault (remote wins when configured), then silently
  // unlock from the session key cache when possible.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let stored: StoredVault | null = loadVault();
      if (remoteEnabled) {
        try {
          const remote = await fetchRemoteState(stored?.revision ?? 0);
          if (remote) {
            syncDebug(
              `boot: local revision ${stored?.revision ?? 0}, server revision ${remote.revision},`,
              `${remote.deltas.length} new delta(s)`,
              remote.snapshot ? `+ snapshot at seq ${remote.snapshot.seq}` : ''
            );
            pendingRemoteRef.current = remote;
            if (remote.snapshot) {
              // The server compacted or re-keyed: its snapshot replaces the
              // local cache so unlocking uses the current KDF params.
              const snapVault = snapshotToVault(remote, remote.snapshot);
              saveVault(snapVault, remote.snapshot.seq);
              stored = { vault: snapVault, revision: remote.snapshot.seq };
            }
          }
        } catch {
          // Worker unreachable: fall back to the local encrypted cache.
        }
      }
      if (cancelled) return;
      versionRef.current = stored?.revision ?? 0;
      dirtyRef.current = false;
      setHasVault(stored !== null);

      if (stored && loadCachedKey()) {
        try {
          const key = await importCachedKey(loadCachedKey()!);
          const decrypted = await decryptVault(stored.vault, key);
          if (cancelled) return;
          keyRef.current = key;
          metaRef.current = { salt: stored.vault.salt, iterations: stored.vault.iterations };
          await applyPending(decrypted);
        } catch {
          clearCachedKey();
        }
      }
      if (!cancelled) setBooting(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [remoteEnabled, applyPending]);

  const handleSetup = useCallback(
    async (password: string) => {
      setBusy(true);
      setError(null);
      try {
        const initial = loadLegacyData() ?? seed();
        const { vault, key } = await createVault(password, initial);
        clearLegacyData();
        keyRef.current = key;
        metaRef.current = { salt: vault.salt, iterations: vault.iterations };
        saveCachedKey(await exportKey(key));

        let revision = 0;
        if (remoteEnabled) {
          try {
            revision = await pushRemoteSnapshot(vault, 0);
          } catch (err) {
            if (err instanceof SyncConflictError) {
              setError('A vault already exists on the server. Reload the page to unlock it.');
              return;
            }
            // Worker unreachable: the local vault stays the source until next sync.
          }
        }

        versionRef.current = revision;
        snapshotSeqRef.current = revision;
        baseRef.current = initial;
        dirtyRef.current = false;
        saveVault(vault, revision);
        setHasVault(true);
        setData(initial);
      } catch {
        setError('Encryption failed. Please try again.');
      } finally {
        setBusy(false);
      }
    },
    [remoteEnabled]
  );

  const handleUnlock = useCallback(
    async (password: string) => {
      const stored = loadVault();
      if (!stored) return;
      setBusy(true);
      setError(null);
      try {
        const { key, data: decrypted } = await unlockVault(stored.vault, password);
        keyRef.current = key;
        metaRef.current = { salt: stored.vault.salt, iterations: stored.vault.iterations };
        versionRef.current = stored.revision;
        saveCachedKey(await exportKey(key));
        await applyPending(decrypted);
      } catch (err) {
        setError(
          err instanceof WrongPasswordError ? 'Wrong password.' : 'Could not decrypt your data.'
        );
      } finally {
        setBusy(false);
      }
    },
    [applyPending]
  );

  const handleLock = useCallback(() => {
    keyRef.current = null;
    metaRef.current = null;
    clearCachedKey();
    setData(null);
    setConflict(null);
    setError(null);
  }, []);

  const handleChangePassword = useCallback(
    async (current: string, next: string) => {
      const stored = loadVault();
      if (!stored) throw new Error('No vault');
      // Throws WrongPasswordError if the current password does not match.
      const { data: decrypted } = await unlockVault(stored.vault, current);
      const { vault: newVault, key } = await createVault(next, decrypted);
      keyRef.current = key;
      metaRef.current = { salt: newVault.salt, iterations: newVault.iterations };

      let revision = versionRef.current;
      if (remoteEnabled) {
        try {
          // A new key invalidates every existing delta: push a full snapshot,
          // which also clears the server's delta log.
          revision = await pushRemoteSnapshot(newVault, versionRef.current);
        } catch (err) {
          if (err instanceof SyncConflictError) throw err;
          // Offline: keep the local revision, it syncs on the next save.
        }
      }
      versionRef.current = revision;
      snapshotSeqRef.current = revision;
      saveVault(newVault, revision);
      saveCachedKey(await exportKey(key));
    },
    [remoteEnabled]
  );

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
        mode={hasVault ? 'unlock' : 'setup'}
        busy={busy}
        error={error}
        hasLegacyData={hasLegacyData}
        onSubmit={(password) => (hasVault ? handleUnlock(password) : handleSetup(password))}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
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
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      onLock={handleLock}
      onChangePassword={handleChangePassword}
      onDraggingChange={setDragging}
      conflictActive={conflict !== null}
      onConflictKeepMine={() => void keepMine()}
      onConflictTakeTheirs={() => void takeTheirs()}
    />
  );
}
