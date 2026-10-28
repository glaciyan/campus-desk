import { useEffect, useRef, useSyncExternalStore } from 'react';

/**
 * The open dialogs (Modal, TaskSheet), oldest first. Layers above the page, bottom to top:
 * the search bar (under a dialog's backdrop, so it sleeps while one is open), dialogs, popovers,
 * and the expanded island, which floats over all of them. Esc and backdrop clicks belong to the
 * topmost layer only.
 */
let stack: readonly symbol[] = [];
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Registers the calling dialog while it is mounted; returns whether it is the topmost one. */
export function useDialogLayer(): () => boolean {
  const id = useRef<symbol>(null);
  if (!id.current) id.current = Symbol('dialog');
  useEffect(() => {
    const mine = id.current!;
    stack = [...stack, mine];
    emit();
    return () => {
      stack = stack.filter((s) => s !== mine);
      emit();
    };
  }, []);
  return () => stack[stack.length - 1] === id.current;
}

export const dialogOpen = () => stack.length > 0;

/** Whether any dialog is open. */
export const useDialogOpen = () => useSyncExternalStore(subscribe, dialogOpen);
