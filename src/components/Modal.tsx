import type { ReactNode } from 'react';
import { useEscape } from '../lib/useEscape';
import Icon from './Icons';

/** A dialog over a dimmed backdrop; a click outside or Escape closes it. `className` adds modifiers to `.modal`. */
export default function Modal({ onClose, className, children }: { onClose: () => void; className?: string; children: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <div className={className ? `modal ${className}` : 'modal'} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export const CloseButton = ({ onClose }: { onClose: () => void }) => (
  <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
    <Icon name="x" size={18} />
  </button>
);

/** A dialog's title row. */
export const ModalHead = ({ title, onClose }: { title: string; onClose: () => void }) => (
  <header className="modal__head">
    <h2>{title}</h2>
    <CloseButton onClose={onClose} />
  </header>
);
