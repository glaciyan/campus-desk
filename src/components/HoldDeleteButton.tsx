import { useRef, useState, type KeyboardEvent, type PointerEvent, type TransitionEvent } from 'react';
import { t } from '../i18n';
import { cx } from '../lib/cx';
import Icon from './Icons';

/**
 * A delete button that has to be held down. While held it grows to the left
 * and a red bar fills it ("Deleting..."); `onConfirm` runs only when the bar is
 * full. Letting go, moving away or losing focus first cancels. The hold time is
 * the CSS transition on `.hold-delete__fill`.
 */
export default function HoldDeleteButton({ label, onConfirm, className }: { label: string; onConfirm: () => void; className?: string }) {
  const [holding, setHolding] = useState(false);
  // The transition back (on release) also ends; only the forward one confirms.
  const holdingRef = useRef(false);

  const hold = (on: boolean) => {
    holdingRef.current = on;
    setHolding(on);
  };

  const filled = (e: TransitionEvent) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'clip-path' || !holdingRef.current) return;
    hold(false);
    onConfirm();
  };

  const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';

  return (
    <button
      type="button"
      className={cx('ghost-btn ghost-btn--danger hold-delete', holding && 'hold-delete--holding', className)}
      aria-label={label}
      title={label}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        // Keeps the hold alive when the pointer drifts off while the button grows.
        e.currentTarget.setPointerCapture(e.pointerId);
        hold(true);
      }}
      onPointerUp={() => hold(false)}
      onPointerCancel={() => hold(false)}
      onLostPointerCapture={() => hold(false)}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return;
        e.preventDefault();
        if (!e.repeat) hold(true);
      }}
      onKeyUp={(e) => isHoldKey(e) && hold(false)}
      onBlur={() => hold(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name="trash" size={16} />
      <span className="hold-delete__text" aria-hidden="true">
        {t('sheet.deleting')}
      </span>
      <span className="hold-delete__fill" aria-hidden="true" onTransitionEnd={filled}>
        <Icon name="trash" size={16} />
        <span className="hold-delete__text">{t('sheet.deleting')}</span>
      </span>
    </button>
  );
}
