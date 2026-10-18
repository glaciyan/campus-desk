import { useState, type FormEvent } from 'react';
import { t } from '../i18n';
import { notify } from '../jobs';
import { WrongPasswordError } from '../lib/crypto';
import { OfflineError } from '../lib/remote';
import type { AccountActions } from './Workspace';
import Field from './Field';
import Icon from './Icons';
import Modal, { ModalHead } from './Modal';

interface Props {
  account: AccountActions;
  onClose: () => void;
}

function errorText(err: unknown, wrong: string): string {
  if (err instanceof WrongPasswordError) return wrong;
  if (err instanceof OfflineError) return t('account.needOnline');
  return t('account.generic');
}

export default function SecurityDialog({ account, onClose }: Props) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 10) {
      setError(t('account.tooShort'));
      return;
    }
    if (next !== confirm) {
      setError(t('account.mismatch'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await account.onChangePassword(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      notify({
        heading: t('account.passwordChanged'),
        message: account.synced ? t('account.passwordChangedOthers') : t('account.passwordChangedLocal'),
        icon: 'lock',
        short: t('account.passwordChangedShort'),
      });
    } catch (err) {
      setError(errorText(err, t('account.currentWrong')));
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !deletePassword) return;
    if (!window.confirm(t('account.confirmDelete', { name: account.username }))) return;
    setBusy(true);
    setError(null);
    try {
      await account.onDeleteAccount(deletePassword);
    } catch (err) {
      setError(errorText(err, t('account.passwordWrong')));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} label={t('account.title')}>
      <ModalHead title={t('account.title')} onClose={onClose} />

      <div className="account__who">
        <Icon name="user" size={15} />
        <strong>{account.username}</strong>
        <span>{account.synced ? t('account.synced') : t('account.deviceOnly')}</span>
      </div>

      <p className="account__info">{t('account.info')}</p>

      <form onSubmit={changePassword}>
        <h3 className="account__section">{t('account.changePassword')}</h3>
        <Field
          label={t('account.current')}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
        />
        <div className="field-row">
          <Field
            label={t('account.new')}
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={setNext}
          />
          <Field
            label={t('account.confirmNew')}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={setConfirm}
          />
        </div>
        <div className="account__actions">
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || !current || !next || !confirm}
          >
            {busy && !deleting ? t('account.working') : t('account.changePassword')}
          </button>
        </div>
      </form>

      {error && <p className="gate__error">{error}</p>}

      <h3 className="account__section">{t('account.thisDevice')}</h3>
      <div className="account__actions">
        <button type="button" className="btn" onClick={account.onLock}>
          <Icon name="lock" size={14} /> {t('account.lock')}
        </button>
        {account.synced && (
          <button type="button" className="btn" onClick={account.onSignOut}>
            {t('account.signOut')}
          </button>
        )}
      </div>

      <h3 className="account__section">{t('account.danger')}</h3>
      {deleting ? (
        <form onSubmit={deleteAccount}>
          <Field
            label={t('account.deletePassword')}
            type="password"
            autoComplete="current-password"
            autoFocus
            value={deletePassword}
            onChange={setDeletePassword}
          />
          <div className="account__actions">
            <button type="button" className="btn" onClick={() => setDeleting(false)}>
              {t('account.cancel')}
            </button>
            <button
              type="submit"
              className="btn btn--danger"
              disabled={busy || !deletePassword}
            >
              {busy ? t('account.deleting') : t('account.deleteForever')}
            </button>
          </div>
        </form>
      ) : (
        <div className="account__actions">
          <button type="button" className="btn btn--danger" onClick={() => setDeleting(true)}>
            <Icon name="trash" size={14} /> {t('account.delete')}
          </button>
        </div>
      )}
    </Modal>
  );
}
