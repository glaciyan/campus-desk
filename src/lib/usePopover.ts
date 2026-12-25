import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOutsideClick } from './useOutsideClick';

interface PopoverPosition {
  top: number;
  left: number;
}

const MARGIN = 8;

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
    const visual = window.visualViewport;
    const vw = visual?.width ?? window.innerWidth;
    const vh = visual?.height ?? window.innerHeight;
    let left = rect.left;
    if (left + width > vw - MARGIN) {
      left = vw - MARGIN - width;
    }
    left = Math.max(MARGIN, left);
    const height = popoverRef.current?.offsetHeight ?? 320;
    let top = rect.bottom + 6;
    if (top + height > vh - MARGIN) {
      top = Math.max(MARGIN, rect.top - 6 - height);
    }
    setPosition({ top, left });
  }, [width]);

  useLayoutEffect(() => {
    if (open) updatePosition();
    else setPosition(null);
  }, [open, updatePosition]);

  useOutsideClick([triggerRef, popoverRef], close, open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const visual = window.visualViewport;
    visual?.addEventListener('resize', updatePosition);
    visual?.addEventListener('scroll', updatePosition);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      visual?.removeEventListener('resize', updatePosition);
      visual?.removeEventListener('scroll', updatePosition);
    };
  }, [open, close, updatePosition]);

  return { triggerRef, popoverRef, position };
}

export type PopoverAnchor = ReturnType<typeof usePopoverAnchor>;
