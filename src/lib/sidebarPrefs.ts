import { useEffect, useState } from 'react';
import { storageGetJson, storageSetJson } from './storage';

/**
 * The sidebar's width and collapsed state: a device preference like the theme,
 * kept in localStorage (never in the vault).
 */
const KEY = 'study-kanban.sidebar';

export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 360;
export const SIDEBAR_DEFAULT = 236;
/** Width of the collapsed icon rail (keep in sync with `--sidebar-rail` in index.css). */
export const SIDEBAR_RAIL = 52;
/** Dragging the edge this far below the minimum collapses the sidebar. */
export const SIDEBAR_SNAP = 60;
/** Below this viewport width the rail is forced and there is no handle (index.css has the same query). */
export const NARROW_QUERY = '(max-width: 900px)';

export interface SidebarPrefs {
  width: number;
  collapsed: boolean;
}

export const clampSidebarWidth = (width: number) =>
  Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Number.isFinite(width) ? width : SIDEBAR_DEFAULT)));

export function loadSidebarPrefs(): SidebarPrefs {
  const saved = storageGetJson<Partial<SidebarPrefs>>(KEY);
  return {
    width: clampSidebarWidth(typeof saved?.width === 'number' ? saved.width : SIDEBAR_DEFAULT),
    collapsed: saved?.collapsed === true,
  };
}

export function saveSidebarPrefs(patch: Partial<SidebarPrefs>): void {
  storageSetJson(KEY, { ...loadSidebarPrefs(), ...patch });
}

/** Whether a media query matches, following changes. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const list = matchMedia(query);
    const onChange = () => setMatches(list.matches);
    onChange();
    list.addEventListener?.('change', onChange);
    return () => list.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}
