import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref, type TransitionEvent } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../lib/cx';
import Icon, { type IconName } from './Icons';

interface Props {
  icon: IconName;
  /** The accessible name, also the tooltip. */
  label: string;
  /** Shown beside the icon while the button is held ("Deleting..."). */
  holdingText: string;
  /** Shown for a moment after a quick click, which does nothing else ("Hold to delete"). */
  hintText: string;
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
/** Let go sooner than this, a press was a click: it gets the hint. Later, it is a hold called off. */
const CLICK_MS = 400;
/** How long the hint stays. */
const HINT_MS = 1600;
/** How long the retreat takes before the overlay is removed (matches the CSS). */
const RETREAT_MS = 260;

/**
 * An icon button for an action that must be meant: it has to be held down.
 * The button itself never changes. While it is held, an overlay (a portal into
 * the body, so it covers whatever is around and nothing shifts) appears on
 * top of it, grows to the left to 4x its width (more for a small button) and a
 * bar fills it, with `holdingText` at its left edge. `onConfirm` runs only when the bar is full. Letting go,
 * moving away or losing focus first cancels. A quick click opens the overlay
 * too, without the bar, and shows `hintText` for a moment. The hold time is
 * the CSS transition on `.hold-overlay__fill` (`holdMs`); the shake follows the
 * same progress (`--hold-progress`, see index.css). Space/Enter held on the
 * focused button work like the pointer.
 */
export default function HoldButton({ icon, label, holdingText, hintText, onConfirm, tone = 'accent', holdMs = 1200, shake = 2, className }: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  // The overlay exists from the press until it has shrunk back after a release.
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [holding, setHolding] = useState(false);
  const [hinting, setHinting] = useState(false);
  // Outlives `hinting`, so the text doesn't change while the overlay shrinks back.
  const [text, setText] = useState(holdingText);
  /** The overlay's width with the hint in it, once measured. */
  const [hintWidth, setHintWidth] = useState(0);
  // The transition back (on release) also ends; only the forward one confirms.
  const holdingRef = useRef(false);
  const removal = useRef<number | undefined>(undefined);
  const press = useRef(0);
  const pressStart = useRef(0);
  // When the hint opened, 0 while there is none.
  const hintStart = useRef(0);
  // When the bar started filling; a full bar is only believed once the hold time has passed.
  const fillStart = useRef(0);

  useEffect(() => () => window.clearTimeout(removal.current), []);

  const retreat = () => {
    hintStart.current = 0;
    setHolding(false);
    setHinting(false);
    window.clearTimeout(removal.current);
    removal.current = window.setTimeout(() => setAnchor(null), RETREAT_MS);
  };

  // The overlay is fixed, so scrolling would leave the hint behind: it closes instead.
  useEffect(() => {
    if (!hinting) return;
    window.addEventListener('scroll', retreat, true);
    return () => window.removeEventListener('scroll', retreat, true);
  }, [hinting]);

  useLayoutEffect(() => {
    if (!hinting || !anchor || !textRef.current) return;
    // The icon with the same space on both sides, the gap, and the text.
    setHintWidth(anchor.width + 6 + textRef.current.scrollWidth);
  }, [hinting, anchor, text]);

  const showHint = () => {
    // The width it opens from has to be computed once, even if the press was shorter than a frame.
    overlayRef.current?.getBoundingClientRect();
    hintStart.current = performance.now();
    setHolding(false);
    setText(hintText);
    setHinting(true);
    removal.current = window.setTimeout(retreat, HINT_MS);
  };

  /** `clicked`: the button was let go, rather than the hold being interrupted. */
  const hold = (on: boolean, clicked = false) => {
    if (on === holdingRef.current) return;
    holdingRef.current = on;
    window.clearTimeout(removal.current);
    if (!on) {
      if (clicked && performance.now() - pressStart.current < CLICK_MS) showHint();
      else retreat();
      return;
    }
    pressStart.current = performance.now();
    setText(holdingText);
    // Held while the hint is open: the bar fills the overlay that is there. Not until the bar of the
    // click before has run back, or it would start part full.
    const reuse = hintStart.current > 0 && performance.now() - hintStart.current > RETREAT_MS;
    hintStart.current = 0;
    setHinting(false);
    if (reuse) {
      fillStart.current = performance.now();
      setHolding(true);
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

  const content = (ref?: Ref<HTMLSpanElement>) => (
    <>
      <Icon name={icon} size={16} />
      <span ref={ref} className="hold-overlay__text">{text}</span>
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
        onPointerUp={() => hold(false, true)}
        onPointerCancel={() => hold(false)}
        onLostPointerCapture={() => hold(false)}
        onKeyDown={(e) => {
          if (!isHoldKey(e)) return;
          e.preventDefault();
          if (!e.repeat) hold(true);
        }}
        onKeyUp={(e) => isHoldKey(e) && hold(false, true)}
        onBlur={() => hold(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Icon name={icon} size={16} />
      </button>
      {anchor &&
        createPortal(
          <div
            key={anchor.press}
            ref={overlayRef}
            className={cx('hold-overlay', `hold-btn--${tone}`, (holding || hinting) && 'hold-overlay--grown', holding && 'hold-overlay--filling', hinting && 'hold-overlay--hint')}
            aria-hidden="true"
            style={
              {
                top: anchor.top,
                height: anchor.height,
                right: anchor.right,
                '--hold-from': `${anchor.width}px`,
                '--hold-to': `${Math.max(anchor.width * GROWTH, anchor.width + MIN_GROWTH_PX, hinting ? hintWidth : 0)}px`,
                '--hold-ms': `${holdMs}ms`,
                '--hold-shake': `${shake}px`,
                '--hold-tilt': `${shake * 2}deg`,
                borderRadius: anchor.radius,
              } as CSSProperties
            }
          >
            {content(textRef)}
            <span className="hold-overlay__fill" onTransitionEnd={filled}>
              {content()}
            </span>
          </div>,
          document.body,
        )}
    </>
  );
}
