import { useEffect, useRef, type RefObject } from 'react';

/**
 * Calls `onOutside` (with the event) on a mousedown outside every element in `refs`, while `active`. Capture
 * phase: ancestors (modals) stop mousedown propagation, which would hide the click from a
 * bubbling listener.
 */
export function useOutsideClick(refs: RefObject<HTMLElement | null>[], onOutside: (e: MouseEvent) => void, active = true) {
  const latest = useRef({ refs, onOutside });
  latest.current = { refs, onOutside };
  useEffect(() => {
    if (!active) return;
    const onDown = (e: MouseEvent) => {
      const { refs, onOutside } = latest.current;
      if (!refs.some((ref) => ref.current?.contains(e.target as Node))) onOutside(e);
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [active]);
}
