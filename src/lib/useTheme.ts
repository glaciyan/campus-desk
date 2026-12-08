import { useEffect, useState, useSyncExternalStore } from 'react';
import { storageGet, storageSet } from './storage';

export type Theme = 'light' | 'dark';
const THEME_KEY = 'study-kanban.theme';

function initialTheme(): Theme {
  const saved = storageGet(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** The colour theme (kept in localStorage, applied as `data-theme` on <html>) and a toggle. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    storageSet(THEME_KEY, theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}

/**
 * The colour palette, per device like the theme and independent of it: cool
 * (blue on gray, the default) or warm (clay on linen). Applied as
 * `data-palette` on <html>; index.css holds a block per palette and theme.
 */
export type Palette = 'cool' | 'warm';
export const PALETTES: Palette[] = ['cool', 'warm'];
const PALETTE_KEY = 'study-kanban.palette';

/** Each palette's logo, also the favicon: the same artwork in the palette's color. */
export const LOGO_SRC: Record<Palette, string> = { cool: '/favicon.svg', warm: '/favicon-warm.svg' };

let palette: Palette = storageGet(PALETTE_KEY) === 'warm' ? 'warm' : 'cool';
const listeners = new Set<() => void>();

/** Puts the palette on <html> and in the favicon; main.tsx calls it once before the first render. */
export function applyPalette(): void {
  document.documentElement.dataset.palette = palette;
  document.querySelector('link[rel="icon"]')?.setAttribute('href', LOGO_SRC[palette]);
}

export function getPalette(): Palette {
  return palette;
}

export function setPalette(next: Palette): void {
  if (next === palette) return;
  palette = next;
  storageSet(PALETTE_KEY, next);
  applyPalette();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current palette, re-rendering on change (the logo, the settings row). */
export function usePalette(): Palette {
  return useSyncExternalStore(subscribe, getPalette);
}
