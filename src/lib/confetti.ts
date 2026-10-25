import confetti from 'canvas-confetti';

const CONFETTI_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ef4444'];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Fires the celebration at the card's actual position: the card element is
 * looked up after the next paint, so the move that marked it done has
 * committed and the card sits where it ends up. Falls back to a screen
 * origin when the card is not rendered (collapsed column, calendar view).
 * `delayMs` waits for a dropped card to land first.
 */
export function fireConfettiAtCard(taskId: string, delayMs = 0) {
  const fire = () => {
    // The card in its column, not a lifted copy still landing (the drag overlay).
    const rect = document
      .querySelector(`[data-task-id="${CSS.escape(taskId)}"]:not(.card--overlay)`)
      ?.getBoundingClientRect();
    confetti({
      particleCount: 130,
      spread: 75,
      startVelocity: 38,
      origin: rect
        ? {
            x: clamp01((rect.left + rect.width / 2) / window.innerWidth),
            y: clamp01((rect.top + rect.height / 2) / window.innerHeight),
          }
        : { y: 0.6 },
      colors: CONFETTI_COLORS,
    });
  };
  setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(fire)), delayMs);
}
