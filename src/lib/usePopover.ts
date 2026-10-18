import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface PopoverPosition {
  top: number;
  left: number;
}

const MARGIN = 8;

/**
 * Open popovers, innermost last (a DatePicker opened inside the session
 * popover). Only the innermost answers Escape, and a click inside a popover
 * opened later is not an outside click for the ones below it.
 */
const openStack: { current: HTMLDivElement | null }[] = [];

/**
 * Anchors a fixed-position popover (rendered in a portal) to a trigger button.
 * Handles placement, viewport flipping, outside clicks, Escape, and re-anchoring
 * on scroll/resize.
 */
export function usePopoverAnchor(open: boolean, close: () => void, width: number) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<PopoverPosition | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    let left = rect.left;
    if (left + width > window.innerWidth - MARGIN) {
      left = window.innerWidth - MARGIN - width;
    }
    left = Math.max(MARGIN, left);
    const height = popoverRef.current?.offsetHeight ?? 320;
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - MARGIN) {
      top = Math.max(MARGIN, rect.top - 6 - height);
    }
    setPosition({ top, left });
  }, [width]);

  useLayoutEffect(() => {
    if (open) updatePosition();
    else setPosition(null);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    openStack.push(popoverRef);
    const above = () => openStack.slice(openStack.indexOf(popoverRef) + 1);
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target) &&
        !above().some((ref) => ref.current?.contains(target))
      ) {
        close();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && above().length === 0) {
        e.stopPropagation();
        close();
      }
    };
    // Capture phase: ancestor components may stop mousedown propagation
    // (e.g. modals preventing backdrop close), which would otherwise hide
    // outside clicks from this listener.
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      openStack.splice(openStack.indexOf(popoverRef), 1);
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, close, updatePosition]);

  return { triggerRef, popoverRef, position };
}
