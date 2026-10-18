import type { Status } from '../types';
import type { Token } from './tokens';

/**
 * Opens the search bar with a query from elsewhere in the app (a column's or
 * a calendar day's "Add task" starts `task` there). `status` is where the
 * `task` command puts the new task instead of To do.
 */
export interface Prefill {
  tokens: Token[];
  status?: Status;
}

let listener: ((p: Prefill) => void) | null = null;

export function openSearchWith(prefill: Prefill) {
  listener?.(prefill);
}

/** SearchBar registers itself; returns the unsubscribe. */
export function onSearchPrefill(fn: (p: Prefill) => void): () => void {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}
