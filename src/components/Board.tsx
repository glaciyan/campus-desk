import { useCallback, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { t } from '../i18n';
import { STATUSES, STATUS_LABELS, type Course, type Status, type Task } from '../types';
import Column, { type ColumnAction } from './Column';
import { CardView } from './TaskCard';
import { primeCardSounds } from '../lib/chime';
import {
  ARROW_STEPS,
  centerOf,
  centeredOn,
  dragFeedback,
  dragPoint,
  dropAnimation,
  screenReaderInstructions,
  targetsAt,
  useDragSensors,
  useDwell,
} from '../lib/dnd';

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  /**
   * A drop: the task into `status`, directly before `beforeId` (null: at the
   * end). `hidden` when it landed in a collapsed column, out of sight.
   */
  onPlace: (taskId: string, status: Status, beforeId: string | null, hidden: boolean) => void;
  /** A Backlog card's "To do" button. */
  onPull: (task: Task) => void;
  columnActions: Partial<Record<Status, ColumnAction[]>>;
  onDraggingChange?: (dragging: boolean) => void;
}

/** Each column's cards, in board order. */
type Lists = Record<Status, Task[]>;

const isStatus = (id: UniqueIdentifier): id is Status => STATUSES.includes(id as Status);

/** The gap between columns (.board in index.css): each column's target reaches halfway into it. */
const COLUMN_GAP = 14;

/** The column of `id`, a card or a column itself. */
function columnOf(lists: Lists, id: string): Status | undefined {
  if (isStatus(id)) return id;
  return STATUSES.find((s) => lists[s].some((t) => t.id === id));
}

/**
 * `lists` with the card moved into the column `overId` is in: before that
 * card, or at the end when `overId` is the column. `lists` itself when the
 * card is in that column already (moving inside one column is the sortable's
 * preview until the drop).
 */
function moveAcross(lists: Lists, task: Task, overId: string): Lists {
  const from = columnOf(lists, task.id);
  const to = columnOf(lists, overId);
  if (!from || !to || from === to) return lists;
  const list = [...lists[to]];
  const i = overId === to ? -1 : list.findIndex((t) => t.id === overId);
  list.splice(i < 0 ? list.length : i, 0, to === task.status ? task : { ...task, status: to });
  return { ...lists, [from]: lists[from].filter((t) => t.id !== task.id), [to]: list };
}

/**
 * The board. While a card is held, the columns show a preview (`lists`) that
 * lives here only: AppData changes once, on the drop (`onPlace`), and Esc or
 * a drop outside every column leaves it untouched.
 */
export default function Board({
  tasks,
  courseById,
  onEdit,
  onAddTask,
  onPlace,
  onPull,
  columnActions,
  onDraggingChange = () => {},
}: Props) {
  const [lists, setLists] = useState<Lists | null>(null);
  // The same preview for dnd-kit's callbacks, which run between renders.
  const listsRef = useRef<Lists | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<Status | null>(null);
  // The Old archive column starts collapsed; any column can be collapsed.
  const [collapsed, setCollapsed] = useState<Partial<Record<Status, boolean>>>({ old: true });
  // Collapsed columns a held card rested on: open until the drop, so the
  // layout never shifts under the pointer.
  const [peeked, setPeeked] = useState<Partial<Record<Status, boolean>>>({});
  // The drop, for the screen reader's announcement after the preview is gone.
  const droppedRef = useRef<{ status: Status; position: number; count: number } | null>(null);
  // Whether the held card has left its starting slot yet (for the announcements).
  const movedRef = useRef(false);
  const feedback = dragFeedback(onDraggingChange);

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const byStatus = useMemo(() => {
    const lists = Object.fromEntries(STATUSES.map((s) => [s, [] as Task[]])) as Lists;
    // A status this build does not know (a newer client added one) shows in
    // To do rather than crashing the board.
    for (const t of tasks) (lists[t.status] ?? lists.todo).push(t);
    return lists;
  }, [tasks]);

  const preview = (next: Lists | null) => {
    listsRef.current = next;
    setLists(next);
  };

  const shown = lists ?? byStatus;
  const isCollapsed = (s: Status) => Boolean(collapsed[s]) && !peeked[s];

  // Resting on a collapsed column opens it.
  useDwell(activeId && overColumn && isCollapsed(overColumn) ? overColumn : null, (s) =>
    setPeeked((p) => ({ ...p, [s]: true }))
  );

  const onToggleCollapsed = useCallback((s: Status) => setCollapsed((c) => ({ ...c, [s]: !c[s] })), []);

  /**
   * The column under the point decides (never a nearer card corner in the
   * next column); columns are full-height lanes, so the space under a short
   * column counts too. In it, the slot is how many of its other cards have
   * their middle above the point, reported the way the sortable reads `over`:
   * in the card's own column the card whose place it takes (itself: no
   * move), in another the card it goes before, or the column for its end.
   */
  const collisionDetection = useCallback<CollisionDetection>((args) => {
    const lists = listsRef.current;
    if (!lists) return [];
    const point = dragPoint(args);
    const [column] = targetsAt(args, point, isStatus, COLUMN_GAP / 2);
    if (!column) return [];
    const list = lists[column.id as Status];
    const others = list.filter((t) => t.id !== args.active.id);
    let slot = 0;
    for (const t of others) {
      const rect = args.droppableRects.get(t.id);
      if (rect && centerOf(rect).y < point.y) slot++;
    }
    const target = others.length < list.length ? list[slot] : others[slot];
    // A collapsed column renders no cards: the column itself is the target.
    const container = target && args.droppableContainers.find((c) => c.id === target.id);
    return container ? [{ id: container.id, data: { droppableContainer: container, value: slot } }] : [column];
  }, []);

  /**
   * Arrow keys while a card is held: up/down to the neighbouring slot, left/right
   * to the same position in the next column (its end when it is shorter, or
   * collapsed). Returns where the lifted card goes: a point the hit test above
   * reads as exactly that slot.
   */
  const keyboardCoordinates = useCallback<KeyboardCoordinateGetter>((event, { context }) => {
    const step = ARROW_STEPS[event.code];
    const lists = listsRef.current;
    const { active, over, collisionRect, droppableRects } = context;
    if (!step || !lists || !active || !collisionRect) return undefined;
    event.preventDefault();
    const status = columnOf(lists, String(active.id));
    if (!status) return undefined;
    const list = lists[status];
    const own = list.findIndex((t) => t.id === active.id);
    // The slot the card shows at now: the place of the card it is over.
    const overId = over ? String(over.id) : String(active.id);
    const slot = overId === status ? list.length - 1 : Math.max(0, list.findIndex((t) => t.id === overId));
    const middle = (id: string) => {
      const rect = droppableRects.get(id);
      return rect && centerOf(rect);
    };
    let point: { x: number; y: number } | undefined;
    if (step.y) {
      const to = slot + step.y;
      const at = list[to] && middle(list[to].id);
      if (!at) return undefined;
      // Just past the middle of the card in that slot, on the side that takes its place.
      point = { x: at.x, y: at.y + Math.sign(to - own) };
    } else {
      const target = STATUSES[STATUSES.indexOf(status) + step.x];
      const lane = target && droppableRects.get(target);
      if (!lane) return undefined;
      const cards = lists[target];
      const at = slot < cards.length ? middle(cards[slot].id) : undefined;
      const last = cards.length > 0 ? droppableRects.get(cards[cards.length - 1].id) : undefined;
      // Before the card at the same position; else below the last card, or the top of an
      // empty (or collapsed, cardless) lane: the column's end.
      point = at
        ? { x: at.x, y: at.y - 1 }
        : { x: lane.left + lane.width / 2, y: last ? last.bottom + 12 : lane.top + 60 };
    }
    return centeredOn(point, collisionRect);
  }, []);

  const sensors = useDragSensors(keyboardCoordinates);

  const onDragStart = ({ active }: DragStartEvent) => {
    feedback.start();
    droppedRef.current = null;
    movedRef.current = false;
    preview(byStatus);
    setActiveId(String(active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const lists = listsRef.current;
    const task = byId.get(String(active.id));
    if (!lists || !task) return;
    if (!over) {
      setOverColumn(null);
      return;
    }
    const next = moveAcross(lists, task, String(over.id));
    if (next !== lists) preview(next);
    setOverColumn(columnOf(next, String(over.id)) ?? null);
  };

  const finish = () => {
    feedback.stop();
    preview(null);
    setActiveId(null);
    setOverColumn(null);
    setPeeked({});
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const lists = listsRef.current;
    const task = byId.get(String(active.id));
    finish();
    // Dropped on nothing: everything stays where it was.
    if (!lists || !task || !over) return;
    const overId = String(over.id);
    const next = moveAcross(lists, task, overId);
    const status = columnOf(next, task.id);
    if (!status) return;
    let list = next[status];
    if (next === lists) {
      // Inside one column the card takes the hovered card's place, or the end.
      const from = list.findIndex((t) => t.id === task.id);
      const to = overId === status ? list.length - 1 : list.findIndex((t) => t.id === overId);
      if (to >= 0 && to !== from) list = arrayMove(list, from, to);
    }
    const at = list.findIndex((t) => t.id === task.id);
    droppedRef.current = { status, position: at + 1, count: list.length };
    // A column opened by resting on it stays open for the card dropped into it.
    if (peeked[status]) setCollapsed((c) => ({ ...c, [status]: false }));
    onPlace(task.id, status, list[at + 1]?.id ?? null, isCollapsed(status));
  };

  const titleOf = (id: UniqueIdentifier) => byId.get(String(id))?.title ?? '';

  /** Column, position and length of the slot over `overId`, for the screen reader. */
  const slotOf = (id: UniqueIdentifier, overId: UniqueIdentifier) => {
    const lists = listsRef.current ?? byStatus;
    const status = columnOf(lists, String(overId));
    if (!status) return null;
    const list = lists[status];
    const has = list.some((t) => t.id === String(id));
    const count = list.length + (has ? 0 : 1);
    const index = list.findIndex((t) => t.id === String(overId));
    return { status: STATUS_LABELS[status], position: index < 0 ? count : index + 1, count };
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const slot = slotOf(active.id, active.id);
      return slot ? t('dnd.pickedColumn', { title: titleOf(active.id), ...slot }) : t('dnd.picked', { title: titleOf(active.id) });
    },
    onDragOver: ({ active, over }) => {
      // The first "over" is the card's own slot, already said by the pick-up.
      if (over?.id === active.id && !movedRef.current) return undefined;
      movedRef.current = true;
      const slot = over && slotOf(active.id, over.id);
      return slot ? t('dnd.overColumn', { title: titleOf(active.id), ...slot }) : t('dnd.overNone', { title: titleOf(active.id) });
    },
    onDragEnd: ({ active }) => {
      const drop = droppedRef.current;
      return drop
        ? t('dnd.droppedColumn', { title: titleOf(active.id), status: STATUS_LABELS[drop.status], position: drop.position, count: drop.count })
        : t('dnd.cancelled', { title: titleOf(active.id) });
    },
    onDragCancel: ({ active }) => t('dnd.cancelled', { title: titleOf(active.id) }),
  };

  // The lifted card takes the form of the column it would land in.
  const heldColumn = activeId && lists ? columnOf(lists, activeId) : undefined;
  const held = heldColumn ? lists?.[heldColumn].find((t) => t.id === activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      // Opening a column or moving a card between columns changes the layout mid-drag.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      accessibility={{ announcements, screenReaderInstructions: screenReaderInstructions() }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
    >
      <div className="board" onPointerDownCapture={primeCardSounds}>
        {STATUSES.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={shown[status]}
            courseById={courseById}
            isOver={overColumn === status}
            collapsed={isCollapsed(status)}
            onToggleCollapsed={onToggleCollapsed}
            onEdit={onEdit}
            onAddTask={onAddTask}
            actions={columnActions[status]}
            compact={status === 'backlog'}
            onPull={status === 'backlog' ? onPull : undefined}
          />
        ))}
      </div>
      {/* Height follows the form (a Backlog card is one line); the width stays the lifted card's. */}
      <DragOverlay dropAnimation={dropAnimation} style={{ height: 'auto' }}>
        {held ? (
          <CardView task={held} course={courseById.get(held.courseId)} overlay compact={heldColumn === 'backlog'} />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
