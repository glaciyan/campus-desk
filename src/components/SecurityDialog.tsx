import { useEffect, useState, type FormEvent } from 'react';
import { WrongPasswordError } from '../lib/crypto';
import Icon from './Icons';

interface Props {
  onClose: () => void;
  onChangePassword: (current: string, next: string) => Promise<void>;
}

export default function SecurityDialog({ onClose, onChangePassword }: Props) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onChangePassword(current, next);
      onClose();
    } catch (err) {
      setError(
        err instanceof WrongPasswordError
          ? 'Current password is wrong.'
          : 'Could not change the password.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className="modal__head">
          <h2>Security</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <p className="modal__hint">
          Your data is encrypted with AES-256-GCM before it leaves this page. The password is
          never sent anywhere. Changing it re-encrypts your data with a new key.
        </p>

        <label className="field">
          <span>Current password</span>
          <input
            type="password"
            autoFocus
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label className="field">
          <span>New password</span>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>

        {error && <p className="gate__error">{error}</p>}

        <footer className="modal__foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || !current || !next || !confirm}
          >
            {busy ? 'Working...' : 'Change password'}
          </button>
        </footer>
      </form>
    </div>
  );
}
