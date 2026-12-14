/**
 * jsdom has no layout: every box is 0×0 at 0,0, so dnd-kit could never tell
 * which column a card is over. This gives the board a simple fixed layout
 * (columns side by side, cards stacked in them) through
 * getBoundingClientRect, which is all dnd-kit measures.
 */
const COLUMN_WIDTH = 300;
const COLUMN_GAP = 20;
const BOARD_TOP = 100;
const CARD_HEIGHT = 80;
const CARD_GAP = 10;
const COLUMN_HEIGHT = 900;

function rect(x: number, y: number, width: number, height: number): DOMRect {
  return new DOMRect(x, y, width, height);
}

function columnBox(section: Element): DOMRect | null {
  const columns = [...document.querySelectorAll('.board > section.column')];
  const index = columns.indexOf(section);
  if (index < 0) return null;
  return rect(index * (COLUMN_WIDTH + COLUMN_GAP), BOARD_TOP, COLUMN_WIDTH, COLUMN_HEIGHT);
}

/**
 * Where the card being dragged was picked up. dnd-kit measures its
 * DragOverlay without the drag transform, which in a browser is the box the
 * card was lifted from.
 */
let overlayOrigin: DOMRect | null = null;

/** The box of `el` on the board, or null when it is not a column or a card. */
export function boardBox(el: Element): DOMRect | null {
  if (el.matches('.board > section.column')) return columnBox(el);
  if (el.matches('.card--overlay') || el.querySelector(':scope > .card--overlay')) return overlayOrigin;
  // A sortable card wrapper (what dnd-kit measures) or the card itself.
  const cardEl = el.matches('.card[data-task-id]') ? el : el.querySelector(':scope > .card[data-task-id]');
  const section = el.closest('.board > section.column');
  if (!cardEl || !section || cardEl.closest('.card--overlay')) return null;
  const column = columnBox(section)!;
  const cards = [...section.querySelectorAll('.card[data-task-id]')];
  const index = cards.indexOf(cardEl);
  return rect(column.x + 10, column.y + 60 + index * (CARD_HEIGHT + CARD_GAP), COLUMN_WIDTH - 20, CARD_HEIGHT);
}

/** Where the pointer goes for `el`: a card's center, or a column's first free slot below its cards. */
export function centerOf(el: Element): { x: number; y: number } {
  const box = boardBox(el);
  if (!box) throw new Error('not on the board');
  if (el.matches('section.column')) {
    const count = el.querySelectorAll('.card[data-task-id]').length;
    return { x: box.x + box.width / 2, y: box.y + 60 + count * (CARD_HEIGHT + CARD_GAP) + CARD_HEIGHT / 2 };
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

let original: typeof Element.prototype.getBoundingClientRect | null = null;

export function installBoardLayout() {
  original ??= Element.prototype.getBoundingClientRect;
  const fallback = original;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return boardBox(this) ?? fallback.call(this);
  };
}

export function removeBoardLayout() {
  if (original) Element.prototype.getBoundingClientRect = original;
  original = null;
}

const pointer = (at: { x: number; y: number }) => ({ clientX: at.x, clientY: at.y, button: 0, buttons: 1, isPrimary: true, pointerId: 1 });

/**
 * Drags a card with the mouse to the center of `target` (a column or a card)
 * the way dnd-kit's PointerSensor sees it: press, move past its 6 px
 * activation distance, move in steps, release. Each step lets React and
 * dnd-kit's animation frames run.
 */
export async function dragCard(
  cardEl: HTMLElement,
  target: Element,
  settle: () => Promise<void>,
  { drop = true }: { drop?: boolean } = {}
) {
  const { fireEvent } = await import('@testing-library/react');
  const from = centerOf(cardEl);
  const to = centerOf(target);
  overlayOrigin = boardBox(cardEl);
  fireEvent.pointerDown(cardEl, pointer(from));
  await settle();
  const steps = 4;
  const path = [{ x: from.x + 8, y: from.y }];
  for (let i = 1; i <= steps; i++) path.push({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  for (const at of path) {
    fireEvent.pointerMove(document, pointer(at));
    await settle();
  }
  if (!drop) return () => finish(to);
  await finish(to);
  return async () => {};

  async function finish(at: { x: number; y: number }) {
    fireEvent.pointerUp(document, pointer(at));
    await settle();
    overlayOrigin = null;
  }
}
