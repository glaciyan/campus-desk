import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from './types';
import { seed } from './seed';
import {
  createVault,
  decryptVault,
  encryptData,
  exportKey,
  importCachedKey,
  unlockVault,
  WrongPasswordError,
  type EncryptedVault,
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
  fetchRemoteVault,
  isRemoteConfigured,
  pushRemoteVault,
  SyncConflictError,
} from './lib/remote';
import Workspace from './components/Workspace';
import VaultGate from './components/VaultGate';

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
  const [conflict, setConflict] = useState<{ vault: EncryptedVault; updatedAt: number } | null>(
    null
  );

  const keyRef = useRef<CryptoKey | null>(null);
  const metaRef = useRef<{ salt: string; iterations: number } | null>(null);
  const versionRef = useRef<number>(0);
  const dataRef = useRef<AppData | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);

  dataRef.current = data;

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

        versionRef.current = 0;
        dirtyRef.current = false;
        saveVault(vault, 0);
        if (remoteEnabled) {
          try {
            versionRef.current = await pushRemoteVault(vault, 0);
            saveVault(vault, versionRef.current);
          } catch (err) {
            if (err instanceof SyncConflictError) {
              setError('A vault already exists on the server. Reload the page to unlock it.');
              return;
            }
            // Worker unreachable: the local vault stays the source until next sync.
          }
        }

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

  const handleUnlock = useCallback(async (password: string) => {
    const stored = loadVault();
    if (!stored) return;
    setBusy(true);
    setError(null);
    try {
      const { key, data: decrypted } = await unlockVault(stored.vault, password);
      keyRef.current = key;
      metaRef.current = { salt: stored.vault.salt, iterations: stored.vault.iterations };
      versionRef.current = stored.updatedAt;
      dirtyRef.current = false;
      saveCachedKey(await exportKey(key));
      setData(decrypted);
    } catch (err) {
      setError(
        err instanceof WrongPasswordError ? 'Wrong password.' : 'Could not decrypt your data.'
      );
    } finally {
      setBusy(false);
    }
  }, []);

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

      let updatedAt = stored.updatedAt;
      if (remoteEnabled) {
        try {
          updatedAt = await pushRemoteVault(newVault, stored.updatedAt);
        } catch (err) {
          if (err instanceof SyncConflictError) throw err;
          // Offline: keep the local version, it syncs on the next save.
        }
      }
      versionRef.current = updatedAt;
      saveVault(newVault, updatedAt);
      saveCachedKey(await exportKey(key));
    },
    [remoteEnabled]
  );

  // Adopt the server's vault. Fails (returns false) if the remote was encrypted
  // with a different password; local state is then left untouched.
  const adoptRemote = useCallback(async (vault: EncryptedVault, updatedAt: number) => {
    const key = keyRef.current;
    if (!key) return false;
    try {
      const decrypted = await decryptVault(vault, key);
      versionRef.current = updatedAt;
      metaRef.current = { salt: vault.salt, iterations: vault.iterations };
      saveVault(vault, updatedAt);
      dirtyRef.current = false;
      setConflict(null);
      setData(decrypted);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Encrypt and persist the current data. On a version conflict the user is
  // asked to choose (keep mine / load theirs) instead of silently losing edits.
  const runSave = useCallback(
    async (keepalive = false) => {
      const key = keyRef.current;
      const meta = metaRef.current;
      const current = dataRef.current;
      if (!key || !meta || !current || savingRef.current) return;
      savingRef.current = true;
      try {
        const vault = await encryptData(key, current, meta.salt, meta.iterations);

        if (!remoteEnabled) {
          saveVault(vault, versionRef.current);
          return;
        }

        try {
          const updatedAt = await pushRemoteVault(vault, versionRef.current, keepalive);
          versionRef.current = updatedAt;
          saveVault(vault, updatedAt);
          dirtyRef.current = false;
          setConflict(null);
        } catch (err) {
          if (err instanceof SyncConflictError) {
            // The server moved ahead while we had local edits: let the user
            // choose instead of clobbering either side.
            try {
              const remote = await fetchRemoteVault();
              if (remote && remote.updatedAt > 0) {
                setConflict({ vault: remote.vault, updatedAt: remote.updatedAt });
              }
            } catch {
              // Server unreachable right now; the next save retries.
            }
          } else {
            // Network failure: cache locally, sync on the next save.
            saveVault(vault, versionRef.current);
          }
        }
      } catch {
        // Encryption failure: keep the app usable in memory.
      } finally {
        savingRef.current = false;
      }
    },
    [remoteEnabled]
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
    // Overwrite the server, basing the write on its current version.
    versionRef.current = conflict.updatedAt;
    setConflict(null);
    await runSave();
  }, [conflict, runSave]);

  const takeTheirs = useCallback(async () => {
    if (!conflict) return;
    await adoptRemote(conflict.vault, conflict.updatedAt);
  }, [conflict, adoptRemote]);

  // Pull-on-focus: when the tab becomes visible, flush pending local edits and
  // adopt the server's version when it moved ahead. If local edits remain and
  // the server diverged, surface the conflict banner instead of clobbering.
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
      let remote;
      try {
        remote = await fetchRemoteVault();
      } catch {
        return;
      }
      if (!remote || remote.updatedAt === versionRef.current) return;
      if (dirtyRef.current) {
        setConflict({ vault: remote.vault, updatedAt: remote.updatedAt });
      } else {
        await adoptRemote(remote.vault, remote.updatedAt);
      }
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('focus', resync);
    return () => {
      document.removeEventListener('visibilitychange', resync);
      window.removeEventListener('focus', resync);
    };
  }, [remoteEnabled, dragging, runSave, adoptRemote]);

  // Boot: resolve the vault (remote wins when configured), then silently
  // unlock from the session key cache when possible.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let stored: StoredVault | null = loadVault();
      if (remoteEnabled) {
        try {
          const remote = await fetchRemoteVault();
          if (remote) {
            saveVault(remote.vault, remote.updatedAt);
            stored = remote;
          }
        } catch {
          // Worker unreachable: fall back to the local encrypted cache.
        }
      }
      if (cancelled) return;
      versionRef.current = stored?.updatedAt ?? 0;
      dirtyRef.current = false;
      setHasVault(stored !== null);

      if (stored && loadCachedKey()) {
        try {
          const key = await importCachedKey(loadCachedKey()!);
          const decrypted = await decryptVault(stored.vault, key);
          if (cancelled) return;
          keyRef.current = key;
          metaRef.current = { salt: stored.vault.salt, iterations: stored.vault.iterations };
          setData(decrypted);
        } catch {
          clearCachedKey();
        }
      }
      if (!cancelled) setBooting(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [remoteEnabled]);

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
