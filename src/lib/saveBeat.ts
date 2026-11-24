/**
 * Typing in a note saves on a slow beat (lib/useVaultSync); leaving the note or
 * the editor asks for the pending save right away.
 */
const listeners = new Set<() => void>();

/** Save what is pending now instead of waiting for the beat. */
export const requestFlush = () => listeners.forEach((fn) => fn());

export function onFlushRequest(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
