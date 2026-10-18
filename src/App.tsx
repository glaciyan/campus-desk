import { useCallback, useEffect, useRef, useState } from 'react';
import { seed } from './seed';
import type { AppData } from './types';
import { isValidUsername, normalizeUsername } from '../shared/protocol';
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
  sealDeviceKeys,
  unwrapVaultKeys,
  wrapVaultKeys,
  WrongPasswordError,
  type VaultKeys,
} from './lib/crypto';
import {
  hasAnyAccount,
  lastUsername,
  loadAccount,
  purgeObsoleteStorage,
  removeAccount,
  saveAccount,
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
  fetchKdfParams,
  isRemoteConfigured,
  login,
  logout,
  OfflineError,
  resumeSession,
  SessionExpiredError,
  signup,
} from './lib/remote';
import { ChainBreakError } from './lib/chain';
import { syncDebug } from './lib/debug';
import { OfflineNoDataError, useVaultSync, type Session } from './lib/useVaultSync';
import { useTheme } from './lib/useTheme';
import Workspace from './components/Workspace';
import VaultGate, { type GateMode } from './components/VaultGate';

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

  const [theme, toggleTheme] = useTheme();

  const [gateMode, setGateMode] = useState<GateMode>(() =>
    hasAnyAccount() || remoteEnabled ? 'signin' : 'signup'
  );
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);

  const sync = useVaultSync({ remoteEnabled, onSessionExpired: () => expireSession() });
  const { sessionRef, runSave } = sync;

  /** Closes the vault in this tab. */
  const reset = useCallback(() => {
    sync.closeVault();
    clearCachedKeys();
    setError(null);
  }, [sync.closeVault]);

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

  /** Opens an account's vault (see useVaultSync); `fresh` seeds a brand new account. */
  const enterVault = useCallback(
    async (account: LocalAccount, keys: VaultKeys, fresh?: AppData) => {
      setUsername(account.username);
      setNotice(null);
      await sync.enterVault(account, keys, fresh);
    },
    [sync.enterVault]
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
        const unlockLocally = async (): Promise<Session> => {
          if (!local) throw new WrongPasswordError();
          const secrets = await deriveAccountSecrets(password, local.salt, local.iterations);
          return { account: local, keys: await unwrapVaultKeys(secrets.kek, local.keyBundle) };
        };
        const unlockRemotely = async (): Promise<Session> => {
          const params = await fetchKdfParams(name);
          const secrets = await deriveAccountSecrets(password, params.salt, params.iterations);
          const account = await login(name, secrets.authKey);
          return { account, keys: await unwrapVaultKeys(secrets.kek, account.keyBundle) };
        };
        let session: Session;
        if (!remoteEnabled) session = await unlockLocally();
        else {
          try {
            session = await unlockRemotely();
          } catch (err) {
            // Offline: unlock with this device's copy of the key bundle.
            if (!(err instanceof OfflineError) || !local) throw err;
            session = await unlockLocally();
          }
        }
        await remember(session.account, session.keys, keepSignedIn);
        await enterVault(session.account, session.keys);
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
    if (sync.hasUnsynced()) await runSave();
    if (
      sync.hasUnsynced() &&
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

  if (booting) {
    return (
      <div className="gate">
      </div>
    );
  }

  if (!sync.data) {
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
      data={sync.data}
      setData={sync.setData}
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
      history={remoteEnabled ? { load: sync.loadHistory, loadVersion: sync.loadVersion } : null}
      onDraggingChange={sync.setDragging}
      conflict={sync.conflict}
      onConflictKeepMine={() => void sync.keepMine()}
      onConflictTakeTheirs={() => void sync.takeTheirs()}
      syncTrouble={sync.syncTrouble}
      onRetrySync={() => void runSave()}
    />
  );
}
