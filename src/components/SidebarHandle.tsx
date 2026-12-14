import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { t } from '../i18n';
import {
  clampSidebarWidth,
  loadSidebarPrefs,
  saveSidebarPrefs,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  SIDEBAR_RAIL,
} from '../lib/sidebarPrefs';

/** A drag that ends left of this sidebar width collapses it; one that passes it from the rail expands it. */
const SNAP_AT = (SIDEBAR_RAIL + SIDEBAR_MIN) / 2;
const STEP = 16;
const BIG_STEP = 48;

interface Props {
  /** The `.app` element: the width lives on it as `--sidebar-w`, so a drag never re-renders the board. */
  appRef: RefObject<HTMLDivElement | null>;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}

/**
 * The sidebar's right edge: drag to resize (below the minimum it snaps to the
 * icon rail, and out of the rail it expands again), click or double-click to
 * toggle, arrows to resize, Enter to toggle. Not rendered on narrow screens.
 */
export default function SidebarHandle({ appRef, collapsed, onCollapsedChange }: Props) {
  const width = useRef(loadSidebarPrefs().width);
  const ref = useRef<HTMLDivElement>(null);
  // What the drag has shown so far, ahead of React (collapse changes go through onCollapsedChange).
  const drag = useRef<{ x: number; from: number; collapsed: boolean; moved: boolean; id: number } | null>(null);
  const openedByClick = useRef(-Infinity);
  const live = useRef(collapsed);
  live.current = collapsed;

  const show = (w: number) => {
    appRef.current?.style.setProperty('--sidebar-w', `${w}px`);
    ref.current?.setAttribute('aria-valuenow', String(w));
  };

  // The saved width before the first paint (Workspace also sets it inline from the same prefs).
  useEffect(() => show(width.current), []); // eslint-disable-line react-hooks/exhaustive-deps

  const setWidth = (w: number) => {
    width.current = clampSidebarWidth(w);
    show(width.current);
    saveSidebarPrefs({ width: width.current });
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    appRef.current?.classList.remove('app--resizing');
    if (d.moved && !d.collapsed) saveSidebarPrefs({ width: width.current });
  };
  useEffect(() => endDrag, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    ref.current?.focus({ preventScroll: true });
    drag.current = { x: e.clientX, from: live.current ? SIDEBAR_RAIL : width.current, collapsed: live.current, moved: false, id: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is gone already (or not a real one): the drag still follows this element's events.
    }
    // No width transition while the edge follows the pointer (the toggle keeps it).
    appRef.current?.classList.add('app--resizing');
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 3) return;
    d.moved = true;
    const wanted = d.from + dx;
    const collapse = wanted < SNAP_AT;
    if (collapse !== d.collapsed) {
      d.collapsed = collapse;
      onCollapsedChange(collapse);
    }
    if (!collapse) {
      width.current = clampSidebarWidth(wanted);
      show(width.current);
    }
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    // A plain click on the rail's edge opens the sidebar: no aiming needed.
    if (!d.moved && live.current) {
      openedByClick.current = performance.now();
      onCollapsedChange(false);
    }
    endDrag();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? BIG_STEP : STEP;
    if (e.key === 'Enter' || e.key === ' ') {
      onCollapsedChange(!collapsed);
    } else if (e.key === 'ArrowRight') {
      if (collapsed) onCollapsedChange(false);
      else setWidth(width.current + step);
    } else if (e.key === 'ArrowLeft') {
      if (collapsed) return;
      if (width.current <= SIDEBAR_MIN) onCollapsedChange(true);
      else setWidth(width.current - step);
    } else if (e.key === 'Home') {
      if (collapsed) onCollapsedChange(false);
      setWidth(SIDEBAR_MIN);
    } else if (e.key === 'End') {
      if (collapsed) onCollapsedChange(false);
      setWidth(SIDEBAR_MAX);
    } else {
      return;
    }
    e.preventDefault();
  };

  return (
    <div
      ref={ref}
      className="sidebar-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={t('sidebar.resize')}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      aria-valuenow={collapsed ? SIDEBAR_MIN : width.current}
      aria-valuetext={collapsed ? t('sidebar.collapsedValue') : undefined}
      title={collapsed ? t('sidebar.expand') : t('sidebar.resizeHint')}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => {
        // The first click of this double-click already opened the rail: leave it open.
        if (performance.now() - openedByClick.current < 600) return;
        onCollapsedChange(!live.current);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
