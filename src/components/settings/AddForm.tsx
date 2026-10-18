import type { ReactNode } from 'react';
import { t } from '../../i18n';
import Icon from '../Icons';

/** The card under a list ("New course", "New link"): its fields, then an Add button; Enter adds. */
export default function AddForm({ canAdd, onAdd, children }: { canAdd: boolean; onAdd: () => void; children: ReactNode }) {
  return (
    <form
      className="linkman__add"
      onSubmit={(e) => {
        e.preventDefault();
        if (canAdd) onAdd();
      }}
    >
      <div className="linkman__add-card">
        <div className="linkman__add-fields">
          {children}
          <button type="submit" className="btn btn--primary" disabled={!canAdd}>
            <Icon name="plus" size={14} />
            {t('settings.add')}
          </button>
        </div>
      </div>
    </form>
  );
}
