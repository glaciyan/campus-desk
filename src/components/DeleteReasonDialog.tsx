import { useState, type FormEvent } from 'react';
import { t } from '../i18n';
import type { Task } from '../types';
import Field from './Field';
import Modal, { ModalHead } from './Modal';

/**
 * The last step of deleting a task, after the delete button was held: say why.
 * The reason is required; the deletion still has Undo afterwards.
 */
export default function DeleteReasonDialog({ task, onDelete, onClose }: { task: Task; onDelete: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (trimmed) onDelete(trimmed);
  };

  return (
    <Modal onClose={onClose} label={t('deleteReason.title')}>
      <ModalHead title={t('deleteReason.title')} onClose={onClose} />
      <form onSubmit={submit}>
        <p className="delete-reason__task">{task.title}</p>
        <Field label={t('deleteReason.label')} value={reason} onChange={setReason} placeholder={t('deleteReason.placeholder')} autoFocus required />
        <div className="delete-reason__actions">
          <button type="button" className="btn" onClick={onClose}>
            {t('deleteReason.cancel')}
          </button>
          <button type="submit" className="btn btn--danger-solid" disabled={!trimmed}>
            {t('deleteReason.delete')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
