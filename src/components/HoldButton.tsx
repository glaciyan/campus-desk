import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type TransitionEvent } from 'react';
import { createPortal } from 'react-dom';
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
  /**
   * How far the icon and text shake at the end of the hold, in px (they tilt
   * 2deg per px). The shake starts at nothing and grows with the progress,
   * slowly at first. 0 turns it off.
   */
  shake?: number;
  /** On the button itself (size, margins, alignment), as for IconButton. */
  className?: string;
}

/** Where the button is, so the overlay can sit exactly on it. */
interface Anchor {
  top: number;
  height: number;
  /** Distance from the viewport's right edge: the overlay grows leftwards from it. */
  right: number;
  width: number;
  radius: string;
  /** One per press: each press gets a fresh overlay, so its bar starts empty and an earlier retreat's events can't reach it. */
  press: number;
}

/** The overlay is this many times as wide as the button. */
const GROWTH = 4;
/** But it grows by at least this many px, so the icon and text fit beside a small button instead of under the finger or cursor. */
const MIN_GROWTH_PX = 88;
/** How long the retreat takes before the overlay is removed (matches the CSS). */
const RETREAT_MS = 260;

/**
 * An icon button for an action that must be meant: it has to be held down.
 * The button itself never changes. While it is held, an overlay (a portal into
 * the body, so it covers whatever is around and nothing shifts) appears on
 * top of it, grows to the left to 4x its width (more for a small button) and a
 * bar fills it, with `holdingText` at its left edge. `onConfirm` runs only when the bar is full. Letting go,
 * moving away or losing focus first cancels. The hold time is the CSS
 * transition on `.hold-overlay__fill` (`holdMs`); the shake follows the same
 * progress (`--hold-progress`, see index.css). Space/Enter held on the
 * focused button work like the pointer.
 */
export default function HoldButton({ icon, label, holdingText, onConfirm, tone = 'accent', holdMs = 1200, shake = 2, className }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The overlay exists from the press until it has shrunk back after a release.
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [holding, setHolding] = useState(false);
  // The transition back (on release) also ends; only the forward one confirms.
  const holdingRef = useRef(false);
  const removal = useRef<number | undefined>(undefined);
  const press = useRef(0);
  // When the bar started filling; a full bar is only believed once the hold time has passed.
  const fillStart = useRef(0);

  useEffect(() => () => window.clearTimeout(removal.current), []);

  const hold = (on: boolean) => {
    if (on === holdingRef.current) return;
    holdingRef.current = on;
    window.clearTimeout(removal.current);
    if (!on) {
      setHolding(false);
      removal.current = window.setTimeout(() => setAnchor(null), RETREAT_MS);
      return;
    }
    const button = buttonRef.current;
    if (!button) return;
    const box = button.getBoundingClientRect();
    setAnchor({
      top: box.top,
      height: box.height,
      right: document.documentElement.clientWidth - box.right,
      width: box.width,
      radius: getComputedStyle(button).borderRadius,
      press: ++press.current,
    });
    // One frame at the button's own size, so the growth has something to start from.
    requestAnimationFrame(() => {
      if (!holdingRef.current) return;
      fillStart.current = performance.now();
      setHolding(true);
    });
  };

  const filled = (e: TransitionEvent) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'clip-path' || !holdingRef.current) return;
    if (performance.now() - fillStart.current < holdMs * 0.9) return;
    // Gone at once rather than shrinking back, so it doesn't sit above the dialog that follows.
    holdingRef.current = false;
    window.clearTimeout(removal.current);
    setHolding(false);
    setAnchor(null);
    onConfirm();
  };

  const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';

  const content = (
    <>
      <Icon name={icon} size={16} />
      <span className="hold-overlay__text">{holdingText}</span>
    </>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={cx('ghost-btn hold-btn', `hold-btn--${tone}`, className)}
        aria-label={label}
        title={label}
        onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
          if (e.button !== 0) return;
          // Keeps the hold alive when the pointer drifts off while the overlay grows.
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
      </button>
      {anchor &&
        createPortal(
          <div
            key={anchor.press}
            className={cx('hold-overlay', `hold-btn--${tone}`, holding && 'hold-overlay--grown')}
            aria-hidden="true"
            style={
              {
                top: anchor.top,
                height: anchor.height,
                right: anchor.right,
                '--hold-from': `${anchor.width}px`,
                '--hold-to': `${Math.max(anchor.width * GROWTH, anchor.width + MIN_GROWTH_PX)}px`,
                '--hold-ms': `${holdMs}ms`,
                '--hold-shake': `${shake}px`,
                '--hold-tilt': `${shake * 2}deg`,
                borderRadius: anchor.radius,
              } as CSSProperties
            }
          >
            {content}
            <span className="hold-overlay__fill" onTransitionEnd={filled}>
              {content}
            </span>
          </div>,
          document.body,
        )}
    </>
  );
}
