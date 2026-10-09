import { useState, type FormEvent } from 'react';
import Icon from './Icons';

interface Props {
  mode: 'setup' | 'unlock';
  busy: boolean;
  error: string | null;
  hasLegacyData: boolean;
  onSubmit: (password: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function VaultGate({
  mode,
  busy,
  error,
  hasLegacyData,
  onSubmit,
  theme,
  onToggleTheme,
}: Props) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const mismatch = mode === 'setup' && confirm.length > 0 && password !== confirm;
  const canSubmit =
    !busy && password.length > 0 && (mode === 'unlock' || (confirm.length > 0 && !mismatch));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit(password);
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
        <span className="sidebar__logo gate__logo">S</span>
        <h1>{mode === 'setup' ? 'Create your password' : 'Study Kanban'}</h1>
        <p className="gate__hint">
          {mode === 'setup'
            ? hasLegacyData
              ? 'Choose a password to encrypt your existing tasks on this device.'
              : 'Choose a password to encrypt your tasks. It never leaves this device.'
            : 'Enter your password to decrypt your tasks.'}
        </p>
        {mode === 'setup' && (
          <p className="gate__warning">
            There is no password recovery. If you forget it, your data cannot be decrypted.
          </p>
        )}

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {mode === 'setup' && (
          <label className="field">
            <span>Confirm password</span>
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
        )}

        {mismatch && <p className="gate__error">Passwords do not match.</p>}
        {error && <p className="gate__error">{error}</p>}

        <button type="submit" className="btn btn--primary gate__submit" disabled={!canSubmit}>
          {busy ? 'Working...' : mode === 'setup' ? 'Encrypt and start' : 'Unlock'}
        </button>
      </form>
    </div>
  );
}
