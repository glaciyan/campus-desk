import { useEffect, useState, type FormEvent } from 'react';
import { WrongPasswordError } from '../lib/crypto';
import { OfflineError } from '../lib/remote';
import type { AccountActions } from './Workspace';
import Icon from './Icons';

interface Props {
  account: AccountActions;
  onClose: () => void;
}

function errorText(err: unknown, wrong: string): string {
  if (err instanceof WrongPasswordError) return wrong;
  if (err instanceof OfflineError) return 'You need to be online for this.';
  return 'Something went wrong. Please try again.';
}

export default function SecurityDialog({ account, onClose }: Props) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 10) {
      setError('Use at least 10 characters.');
      return;
    }
    if (next !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await account.onChangePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(
        account.synced
          ? 'Password changed. Other devices have been signed out.'
          : 'Password changed.'
      );
    } catch (err) {
      setError(errorText(err, 'Current password is wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !deletePassword) return;
    if (!window.confirm(`Permanently delete "${account.username}" and all of its tasks?`)) return;
    setBusy(true);
    setError(null);
    try {
      await account.onDeleteAccount(deletePassword);
    } catch (err) {
      setError(errorText(err, 'Password is wrong.'));
      setBusy(false);
    }
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal__head">
          <h2>Account</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="account__who">
          <Icon name="user" size={15} />
          <strong>{account.username}</strong>
          <span>{account.synced ? 'synced, end-to-end encrypted' : 'this device only'}</span>
        </div>

        <p className="account__info">
          Tasks are encrypted with AES-256-GCM in this browser, and every change is signed, so the
          server can neither read nor alter them. Your password never leaves this page.
        </p>

        <form onSubmit={changePassword}>
          <h3 className="account__section">Change password</h3>
          <label className="field">
            <span>Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <div className="field-row">
            <label className="field">
              <span>New password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Confirm new password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          </div>
          <div className="account__actions">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={busy || !current || !next || !confirm}
            >
              {busy && !deleting ? 'Working...' : 'Change password'}
            </button>
          </div>
        </form>

        {error && <p className="gate__error">{error}</p>}
        {done && <p className="account__done">{done}</p>}

        <h3 className="account__section">This device</h3>
        <div className="account__actions">
          <button type="button" className="btn" onClick={account.onLock}>
            <Icon name="lock" size={14} /> Lock
          </button>
          {account.synced && (
            <button type="button" className="btn" onClick={account.onSignOut}>
              Sign out and remove local copy
            </button>
          )}
        </div>

        <h3 className="account__section">Danger zone</h3>
        {deleting ? (
          <form onSubmit={deleteAccount}>
            <label className="field">
              <span>Password to confirm deletion</span>
              <input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
            </label>
            <div className="account__actions">
              <button type="button" className="btn" onClick={() => setDeleting(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn--danger"
                disabled={busy || !deletePassword}
              >
                {busy ? 'Deleting...' : 'Delete account forever'}
              </button>
            </div>
          </form>
        ) : (
          <div className="account__actions">
            <button type="button" className="btn btn--danger" onClick={() => setDeleting(true)}>
              <Icon name="trash" size={14} /> Delete account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
