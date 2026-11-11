import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type TransitionEvent } from 'react';
import { cx } from '../lib/cx';
import Icon, { type IconName } from './Icons';

interface Props {
  icon: IconName;
  /** The accessible name, also the tooltip. */
  label: string;
  /** Shown beside the icon while the button is held ("Deleting..."). */
  holdingText: string;
  /** Runs once, when the bar is full. */
  onConfirm: () => void;
  /** The colour of the hover, the track and the bar. */
  tone?: 'accent' | 'danger';
  /** How long it has to be held. */
  holdMs?: number;
  className?: string;
}

/**
 * An icon button for an action that must be meant: it has to be held down.
 * While held it grows to the left and a bar fills it, with `holdingText`;
 * `onConfirm` runs only when the bar is full. Letting go, moving away or losing
 * focus first cancels. The hold time is the CSS transition on
 * `.hold-btn__fill` (`holdMs`). Space/Enter held on the focused button work
 * like the pointer.
 */
export default function HoldButton({ icon, label, holdingText, onConfirm, tone = 'accent', holdMs = 1200, className }: Props) {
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
      className={cx('ghost-btn hold-btn', `hold-btn--${tone}`, holding && 'hold-btn--holding', className)}
      style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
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
      <Icon name={icon} size={16} />
      <span className="hold-btn__text" aria-hidden="true">
        {holdingText}
      </span>
      <span className="hold-btn__fill" aria-hidden="true" onTransitionEnd={filled}>
        <Icon name={icon} size={16} />
        <span className="hold-btn__text">{holdingText}</span>
      </span>
    </button>
  );
}
