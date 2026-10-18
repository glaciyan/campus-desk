import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import { useEscape } from '../lib/useEscape';
import IconButton from './IconButton';

/** A dialog over a dimmed backdrop; a click outside or Escape closes it. `className` adds modifiers to `.modal`. */
export default function Modal({ onClose, className, children }: { onClose: () => void; className?: string; children: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className={cx('modal', className)} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export const CloseButton = ({ onClose }: { onClose: () => void }) => <IconButton icon="x" label="Close" size={18} onClick={onClose} />;

/** A dialog's title row. */
export const ModalHead = ({ title, onClose }: { title: string; onClose: () => void }) => (
  <header className="modal__head">
    <h2>{title}</h2>
    <CloseButton onClose={onClose} />
  </header>
);
