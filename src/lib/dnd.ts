import { useEffect, useRef, type KeyboardEvent } from 'react';
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  defaultDropAnimationSideEffects,
  useSensor,
  useSensors,
  type ClientRect,
  type CollisionDescriptor,
  type CollisionDetection,
  type DropAnimation,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { t } from '../i18n';
import { cardSound } from './chime';

/**
 * What the board and the calendar share about dragging: the sensors, the
 * hit test, the drop animation, sounds plus the sync pause, and the hover
 * dwell that opens a collapsed column or flips the month.
 */

/** How long the dropped card takes to land (dnd-kit's drop animation), e.g. before the confetti. */
export const DROP_MS = 220;

/** How long a drag must rest on a collapsed column or a month arrow before it opens or flips. */
export const DWELL_MS = 550;

/** Arrow keys as steps: x is a column or a day, y a card or a week. */
export const ARROW_STEPS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * Mouse after a short move; touch after a press-and-hold, so a swipe still
 * scrolls the page; keyboard with Space (Enter is left to open the item, and
 * also drops). Esc cancels everywhere.
 */
export function useDragSensors(coordinateGetter: KeyboardCoordinateGetter) {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    })
  );
}

/** The pick-up/put-down sounds and the autosave/pull pause, for one drag. */
export function dragFeedback(onDraggingChange: (dragging: boolean) => void) {
  return {
    start() {
      onDraggingChange(true);
      cardSound('pick');
    },
    // A cancelled card goes back where it was: it lands all the same.
    stop() {
      onDraggingChange(false);
      cardSound('drop');
    },
  };
}

export const centerOf = (rect: ClientRect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

/**
 * Where the drag "is": the pointer, or for the keyboard (no pointer) the
 * middle of the lifted card. Every hit test starts from this one point.
 */
export function dragPoint({ pointerCoordinates, collisionRect }: Parameters<CollisionDetection>[0]) {
  return pointerCoordinates ?? centerOf(collisionRect);
}

/**
 * Accepted targets whose box holds `point`, as dnd-kit collisions. `slack`
 * widens each box sideways, so the gap between two columns still belongs to one.
 */
export function targetsAt(
  args: Parameters<CollisionDetection>[0],
  point: { x: number; y: number },
  accept: (id: UniqueIdentifier) => boolean,
  slack = 0
): CollisionDescriptor[] {
  const hits: CollisionDescriptor[] = [];
  for (const container of args.droppableContainers) {
    if (!accept(container.id)) continue;
    const rect = args.droppableRects.get(container.id);
    if (rect && point.x >= rect.left - slack && point.x <= rect.right + slack && point.y >= rect.top && point.y <= rect.bottom) {
      hits.push({ id: container.id, data: { droppableContainer: container, value: 0 } });
    }
  }
  return hits;
}

/** Keyboard target coordinates: the lifted card centred on `point` (dnd-kit wants its top-left). */
export const centeredOn = (point: { x: number; y: number }, lifted: ClientRect) => ({
  x: point.x - lifted.width / 2,
  y: point.y - lifted.height / 2,
});

/** The landing: the lifted card settles onto its slot while the slot's outline fades in. */
export const dropAnimation: DropAnimation = {
  duration: DROP_MS,
  easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0' } } }),
};

/**
 * Calls `onDwell(key)` once `key` has stayed the same for `ms` (and, with
 * `repeatMs`, again every `repeatMs` while it stays). Null means nothing to
 * wait for.
 */
export function useDwell(key: string | null, onDwell: (key: string) => void, ms = DWELL_MS, repeatMs?: number) {
  const handler = useRef(onDwell);
  handler.current = onDwell;
  useEffect(() => {
    if (key === null) return;
    let timer = setTimeout(function fire() {
      handler.current(key);
      if (repeatMs) timer = setTimeout(fire, repeatMs);
    }, ms);
    return () => clearTimeout(timer);
  }, [key, ms, repeatMs]);
}

/**
 * A draggable's keydown: Enter opens the item (unless it is held: then Enter
 * drops it); everything else, Space first, goes to the keyboard sensor.
 */
export function openOnEnter(onKeyDown: unknown, open: (() => void) | undefined, held: boolean) {
  return (e: KeyboardEvent) => {
    if (typeof onKeyDown === 'function') onKeyDown(e);
    if (e.key === 'Enter' && !held && open && e.target === e.currentTarget) {
      e.preventDefault();
      open();
    }
  };
}

/** The hidden help text dnd-kit points every draggable at (aria-describedby). */
export const screenReaderInstructions = (key: 'dnd.instructions' | 'dnd.instructionsCalendar' = 'dnd.instructions') => ({
  draggable: t(key),
});
