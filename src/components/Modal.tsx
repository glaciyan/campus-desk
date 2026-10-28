import type { ReactNode } from 'react';
import { t } from '../i18n';
import { cx } from '../lib/cx';
import { useDialogLayer } from '../lib/layers';
import { useEscape } from '../lib/useEscape';
import IconButton from './IconButton';

/** A dialog over a dimmed backdrop; a click outside or Escape closes it. `label` names it for screen readers, `className` adds modifiers to `.modal`. */
export default function Modal({ onClose, label, className, children }: { onClose: () => void; label: string; className?: string; children: ReactNode }) {
  const isTop = useDialogLayer();
  useEscape(() => isTop() && onClose());
  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className={cx('modal', className)} role="dialog" aria-modal="true" aria-label={label} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export const CloseButton = ({ onClose }: { onClose: () => void }) => <IconButton icon="x" label={t('common.close')} size={18} onClick={onClose} />;

/** A dialog's title row. */
export const ModalHead = ({ title, onClose }: { title: string; onClose: () => void }) => (
  <header className="modal__head">
    <h2>{title}</h2>
    <CloseButton onClose={onClose} />
  </header>
);
