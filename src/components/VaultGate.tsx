import { useState, type FormEvent } from 'react';
import Icon from './Icons';
import Logo from './Logo';

export type GateMode = 'signin' | 'signup';

interface Props {
  mode: GateMode;
  onModeChange: (mode: GateMode) => void;
  busy: boolean;
  error: string | null;
  notice: string | null;
  initialUsername: string;
  /** False for local-only builds: accounts are device profiles. */
  remoteEnabled: boolean;
  initialKeepSignedIn: boolean;
  onSignIn: (username: string, password: string, keepSignedIn: boolean) => void;
  onSignUp: (username: string, password: string, inviteCode: string, keepSignedIn: boolean) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const MIN_PASSWORD = 10;

export default function VaultGate({
  mode,
  onModeChange,
  busy,
  error,
  notice,
  initialUsername,
  remoteEnabled,
  initialKeepSignedIn,
  onSignIn,
  onSignUp,
  theme,
  onToggleTheme,
}: Props) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invite, setInvite] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(initialKeepSignedIn);

  const signup = mode === 'signup';
  const tooShort = signup && password.length > 0 && password.length < MIN_PASSWORD;
  const mismatch = signup && confirm.length > 0 && password !== confirm;
  const canSubmit =
    !busy &&
    username.trim().length > 0 &&
    password.length > 0 &&
    (!signup ||
      (password.length >= MIN_PASSWORD &&
        confirm.length > 0 &&
        !mismatch &&
        (!remoteEnabled || invite.trim().length > 0)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (signup) onSignUp(username, password, invite, keepSignedIn);
    else onSignIn(username, password, keepSignedIn);
  };

  const switchMode = () => {
    setPassword('');
    setConfirm('');
    onModeChange(signup ? 'signin' : 'signup');
  };

  return (
    <div className="gate">
      <button
        type="button"
        className="icon-btn gate__theme"
        onClick={onToggleTheme}
        aria-label="Toggle dark mode"
        title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>

      <form className="gate__card" onSubmit={submit}>
        <Logo size={44} className="gate__logo" />
        <h1>{signup ? 'Create an account' : 'Campus Desk'}</h1>
        <p className="gate__hint">
          {signup
            ? remoteEnabled
              ? 'Your tasks are encrypted in this browser before they are synced. The server never sees them or your password.'
              : 'Your tasks are encrypted and stored on this device only.'
            : 'Sign in to decrypt your tasks.'}
        </p>
        {notice && <p className="gate__notice">{notice}</p>}
        {signup && (
          <p className="gate__warning">
            There is no password recovery. If you forget it, your data cannot be decrypted.
          </p>
        )}

        <label className="field">
          <span>Username</span>
          <input
            autoFocus={!initialUsername || signup}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoFocus={Boolean(initialUsername) && !signup}
            autoComplete={signup ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {signup && (
          <label className="field">
            <span>Confirm password</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        )}
        {signup && remoteEnabled && (
          <label className="field">
            <span>Invite code</span>
            <input
              autoComplete="off"
              spellCheck={false}
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
            />
          </label>
        )}

        <label className="gate__keep">
          <input
            type="checkbox"
            checked={keepSignedIn}
            onChange={(e) => setKeepSignedIn(e.target.checked)}
          />
          <span>Keep me signed in on this device</span>
        </label>
        {keepSignedIn && (
          <p className="gate__keep-hint">
            Anyone using this browser can open your tasks. Don't use it on shared computers.
          </p>
        )}

        {tooShort && <p className="gate__error">Use at least {MIN_PASSWORD} characters.</p>}
        {mismatch && <p className="gate__error">Passwords do not match.</p>}
        {error && <p className="gate__error">{error}</p>}

        <button type="submit" className="btn btn--primary gate__submit" disabled={!canSubmit}>
          {busy ? 'Working...' : signup ? 'Create account' : 'Sign in'}
        </button>
        <button type="button" className="gate__switch" onClick={switchMode} disabled={busy}>
          {signup ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </button>
      </form>
    </div>
  );
}
