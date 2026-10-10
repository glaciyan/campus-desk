/**
 * Sync debug logging, active only under the Vite dev server
 * (`import.meta.env.DEV`) — production builds strip the messages.
 * Everything on the wire is ciphertext, so the logs show the plaintext
 * change summaries next to the encrypted payload sizes.
 */
export function syncDebug(...args: unknown[]): void {
  if (import.meta.env.DEV) {
    console.debug('[sync]', ...args);
  }
}
