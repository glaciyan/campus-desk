import { useEffect, useRef } from 'react';

/**
 * The phone version (components/phone) replaces the sidebar, board and
 * calendar on small touch screens. A narrow desktop window has a fine pointer
 * and keeps the desktop layout. Keep in sync with the query in phone.css.
 */
export const PHONE_QUERY =
  '(pointer: coarse) and (max-width: 640px), (pointer: coarse) and (max-height: 480px) and (max-width: 960px)';

/** The visible height shrinks at least this much when the on-screen keyboard opens. */
const KEYBOARD_MIN = 120;

/**
 * Keeps the app as tall as what is visible above the on-screen keyboard
 * (`--app-h` on <html>; browsers lay the keyboard over the page), and marks
 * <html> with `data-keyboard` while it is open.
 */
export function useVisibleHeight() {
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const root = document.documentElement;
    const measure = () => {
      if (visual.scale > 1.01) return; // pinch-zoomed, not a keyboard
      root.style.setProperty('--app-h', `${Math.round(visual.height)}px`);
      root.toggleAttribute('data-keyboard', root.clientHeight - visual.height > KEYBOARD_MIN);
      // iOS scrolls the page to show the field; the app already fits above the keyboard.
      if (visual.offsetTop > 0) window.scrollTo(0, 0);
    };
    measure();
    visual.addEventListener('resize', measure);
    visual.addEventListener('scroll', measure);
    return () => {
      visual.removeEventListener('resize', measure);
      visual.removeEventListener('scroll', measure);
      root.style.removeProperty('--app-h');
      root.removeAttribute('data-keyboard');
    };
  }, []);
}

/**
 * The phone's back button (or gesture) closes what is on top instead of
 * leaving the app. `close` closes the topmost layer; null when none is open.
 * One history entry guards however many layers there are. It is left in place
 * when a layer is closed by hand (going back in code would race with the next
 * one opening); a back press with nothing open then simply goes back once more.
 */
export function useBackToClose(close: (() => void) | null) {
  const latest = useRef(close);
  latest.current = close;
  const guarded = useRef(false);

  useEffect(() => {
    guarded.current = window.history.state?.phoneLayer === true;
    const onPop = (e: PopStateEvent) => {
      guarded.current = e.state?.phoneLayer === true;
      if (guarded.current) return; // forward, onto the guard
      if (latest.current) latest.current();
      else window.history.back();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Every render: a back press that closed one of two layers needs the guard again.
  useEffect(() => {
    if (!close || guarded.current) return;
    guarded.current = true;
    window.history.pushState({ phoneLayer: true }, '');
  });
}
