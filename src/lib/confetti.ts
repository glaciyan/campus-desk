import confetti from 'canvas-confetti';
import { getPalette, type Palette } from './useTheme';

// Course palette hues (src/seed.ts) plus the palette's own accent (Doing Today's orange; the warm clay),
// earthier in the warm palette: celebration in the app's own colors.
const CONFETTI_COLORS: Record<Palette, string[]> = {
  cool: ['#3799ea', '#9880e7', '#00ab96', '#d7ab00', '#ea6e00', '#cd6cb4'],
  warm: ['#db693a', '#cca422', '#00a692', '#9280d4', '#cc6c8c', '#4995d7'],
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Fires the celebration at the card's actual position: the card element is
 * looked up after the next paint, so the move that marked it done has
 * committed and the card sits where it ends up. Falls back to a screen
 * origin when the card is not rendered (collapsed column, calendar view).
 */
export function fireConfettiAtCard(taskId: string) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const rect = document
        .querySelector(`[data-task-id="${CSS.escape(taskId)}"]`)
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
        colors: CONFETTI_COLORS[getPalette()],
      });
    });
  });
}
