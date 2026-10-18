import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { STATUSES, type Course, type Status, type Task } from '../types';
import Column, { type ColumnAction } from './Column';
import TaskCard from './TaskCard';
import { cardSound, primeCardSounds } from '../lib/chime';
import { fireConfettiAtCard } from '../lib/confetti';

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  onMove: (taskId: string, target: Status, overTaskId?: string, insertAfter?: boolean) => void;
  onReorder: (taskId: string, overTaskId: string) => void;
  /** A Backlog card's "To do" button. */
  onPull: (task: Task) => void;
  columnActions: Partial<Record<Status, ColumnAction[]>>;
  onDraggingChange?: (dragging: boolean) => void;
}

export default function Board({
  tasks,
  courseById,
  onEdit,
  onAddTask,
  onMove,
  onReorder,
  onPull,
  columnActions,
  onDraggingChange = () => {},
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<Status | null>(null);
  // The overlay keeps the size of the card it lifted (dnd-kit fixes its box),
  // so a Backlog card stays compact while dragged; the placeholder in the
  // target column already shows its new form.
  const [dragCompact, setDragCompact] = useState(false);
  // The Old archive column starts collapsed; any column can be collapsed.
  const [collapsedColumns, setCollapsedColumns] = useState<Record<string, boolean>>({
    old: true,
  });
  const startStatusRef = useRef<Status | null>(null);
  // A live cross-column move re-lays out both columns. Until that settles, the
  // collision can point back at the old column and move the card back, every
  // commit (React "maximum update depth"). So right after a move the dragged
  // card is its own target until the next frame.
  const justMovedRef = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justMovedRef.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [tasks]);
  const collisionDetection = useCallback<CollisionDetection>(
    (args) => (justMovedRef.current ? [{ id: args.active.id }] : closestCorners(args)),
    []
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const byStatus = useMemo(() => {
    const map = new Map<Status, Task[]>(STATUSES.map((s) => [s, []]));
    // A status this build does not know (a newer client added one) shows in
    // To do rather than crashing the board.
    const fallback: Task[] = map.get('todo') ?? [];
    for (const t of tasks) (map.get(t.status) ?? fallback).push(t);
    return map;
  }, [tasks]);

  const findContainer = (id: string): Status | undefined => {
    if (STATUSES.includes(id as Status)) return id as Status;
    const status = byId.get(id)?.status;
    return status && !STATUSES.includes(status) ? 'todo' : status;
  };

  const onDragStart = (event: DragStartEvent) => {
    onDraggingChange(true);
    cardSound('pick');
    startStatusRef.current = byId.get(String(event.active.id))?.status ?? null;
    setDragCompact(startStatusRef.current === 'backlog');
    setActiveId(String(event.active.id));
  };

  // True when the dragged card's center is below the hovered card's center,
  // i.e. it should be inserted after rather than before the hovered card.
  const isBelowOverItem = (active: DragOverEvent['active'], over: DragOverEvent['over']) => {
    const activeRect = active.rect.current.translated;
    return Boolean(
      activeRect &&
        over &&
        activeRect.top + activeRect.height / 2 > over.rect.top + over.rect.height / 2
    );
  };

  const onDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeTaskId = String(active.id);
    const overId = String(over.id);
    const activeContainer = findContainer(activeTaskId);
    const overContainer = findContainer(overId);
    setOverColumn(overContainer ?? null);
    if (!activeContainer || !overContainer || activeContainer === overContainer) return;
    // Live cross-column move while dragging.
    justMovedRef.current = true;
    onMove(
      activeTaskId,
      overContainer,
      overId === overContainer ? undefined : overId,
      isBelowOverItem(active, over)
    );
  };

  const onDragEnd = (event: DragEndEvent) => {
    onDraggingChange(false);
    cardSound('drop');
    const { active, over } = event;
    setActiveId(null);
    setOverColumn(null);

    if (over) {
      const activeTaskId = String(active.id);
      const overId = String(over.id);
      const overContainer = findContainer(overId);

      if (overContainer === 'done' && startStatusRef.current !== 'done') {
        fireConfettiAtCard(activeTaskId);
      }

      if (overId !== activeTaskId && byId.has(overId)) {
        const activeContainer = findContainer(activeTaskId);
        if (activeContainer && activeContainer === overContainer) {
          onReorder(activeTaskId, overId);
        }
      }
    }

    startStatusRef.current = null;
  };

  const onDragCancel = () => {
    setActiveId(null);
    setOverColumn(null);
    startStatusRef.current = null;
    onDraggingChange(false);
    // The card goes back where it was: it lands all the same.
    cardSound('drop');
  };

  const activeTask = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div className="board" onPointerDownCapture={primeCardSounds}>
        {STATUSES.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={byStatus.get(status) ?? []}
            courseById={courseById}
            isOver={overColumn === status}
            collapsed={Boolean(collapsedColumns[status])}
            onToggleCollapsed={() =>
              setCollapsedColumns((c) => ({ ...c, [status]: !c[status] }))
            }
            onEdit={onEdit}
            onAddTask={onAddTask}
            actions={columnActions[status]}
            compact={status === 'backlog'}
            onPull={status === 'backlog' ? onPull : undefined}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            course={courseById.get(activeTask.courseId)}
            overlay
            compact={dragCompact}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
