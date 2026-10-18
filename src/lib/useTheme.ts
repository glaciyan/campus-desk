import { useEffect, useState } from 'react';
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
