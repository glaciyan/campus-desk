import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { chime, CUE_CHIMES, getVolume, setVolume } from '../lib/chime';
import { t } from '../i18n';
import Icon from './Icons';

/**
 * The chime volume (Settings > General > Sound): a speaker button that mutes
 * and brings the last level back, a custom track (no native range input, like
 * the other controls), and the level as text. Clicking the track jumps there,
 * dragging follows the pointer, and the keyboard works as for any ARIA slider.
 * Every change applies at once (lib/chime.ts sets it live, so already
 * scheduled chimes follow); a short chime previews it once the change settles.
 */

/** Arrow keys move to the next multiple of this; Page Up/Down and Shift+arrow by two of them. */
const STEP = 0.05;
/** Keyboard changes preview once the keys rest this long, not on every step. */
const PREVIEW_DELAY_MS = 240;
/** Unmuting with no earlier level to return to. */
const DEFAULT_LEVEL = 0.7;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** The next multiple of `size` up or down from v (0.42 -> 0.45 or 0.40). */
function stepFrom(v: number, dir: 1 | -1, size: number) {
  const n = v / size;
  return (dir > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1) * size;
}

/** How many waves the speaker shows. */
const levelOf = (v: number) => (v === 0 ? 0 : v < 0.34 ? 1 : v < 0.67 ? 2 : 3);

export default function VolumeSlider() {
  const [volume, setLocal] = useState(getVolume);
  /** Pressed (the thumb swells; a click jump animates) or dragging (follows the pointer exactly). */
  const [grab, setGrab] = useState<'press' | 'drag' | null>(null);
  const restore = useRef(volume > 0 ? volume : DEFAULT_LEVEL);
  const railRef = useRef<HTMLDivElement>(null);
  const stopPreview = useRef<() => void>(() => {});
  const previewTimer = useRef(0);

  useEffect(() => () => clearTimeout(previewTimer.current), []);

  const apply = (v: number) => {
    const next = Math.round(clamp(v) * 100) / 100;
    if (next > 0) restore.current = next;
    setLocal(next);
    setVolume(next);
  };

  /** One short chime at the new level; a newer preview cuts the last one off. */
  const preview = (delay = 0) => {
    clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      stopPreview.current();
      if (getVolume() > 0) stopPreview.current = chime(CUE_CHIMES.work, 1, 0.2, 0.5);
    }, delay);
  };

  const fromPointer = (clientX: number) => {
    const r = railRef.current?.getBoundingClientRect();
    if (r && r.width > 0) apply((clientX - r.left) / r.width);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); // no text selection; focus by hand instead
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    setGrab('press');
    fromPointer(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!grab) return;
    if (grab !== 'drag') setGrab('drag');
    fromPointer(e.clientX);
  };
  const onRelease = () => {
    if (!grab) return;
    setGrab(null);
    preview();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey ? 2 : 1;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = stepFrom(volume, 1, STEP * big);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = stepFrom(volume, -1, STEP * big);
        break;
      case 'PageUp':
        next = stepFrom(volume, 1, STEP * 2);
        break;
      case 'PageDown':
        next = stepFrom(volume, -1, STEP * 2);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    apply(next);
    preview(PREVIEW_DELAY_MS);
  };

  const toggleMute = () => {
    if (volume > 0) {
      apply(0);
      return;
    }
    apply(restore.current);
    preview();
  };

  const pct = Math.round(volume * 100);
  const muted = volume === 0;
  return (
    <div
      className="volume"
      data-level={levelOf(volume)}
      data-grab={grab ?? undefined}
      style={{ '--v': volume } as CSSProperties}
    >
      <button
        type="button"
        className="volume__mute"
        aria-label={t('volume.muteChimes')}
        aria-pressed={muted}
        title={muted ? t('volume.unmute') : t('volume.mute')}
        onClick={toggleMute}
      >
        <Icon name="volume" size={17} />
      </button>
      <div
        ref={railRef}
        className="volume__slider"
        role="slider"
        tabIndex={0}
        aria-label={t('volume.label')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={muted ? t('volume.off') : `${pct}%`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        onLostPointerCapture={onRelease}
        onKeyDown={onKeyDown}
      >
        <span className="volume__track">
          <span className="volume__fill" />
        </span>
        <span className="volume__thumb" />
      </div>
      <output className="volume__value" aria-hidden="true">
        {muted ? t('volume.off') : `${pct}%`}
      </output>
    </div>
  );
}
