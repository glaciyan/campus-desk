import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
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

const CONFETTI_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ef4444'];

interface Props {
  tasks: Task[];
  courseById: Map<string, Course>;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  onMove: (taskId: string, target: Status, overTaskId?: string, insertAfter?: boolean) => void;
  onReorder: (taskId: string, overTaskId: string) => void;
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
  columnActions,
  onDraggingChange = () => {},
}: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<Status | null>(null);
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
    const map = new Map<Status, Task[]>();
    for (const s of STATUSES) map.set(s, []);
    for (const t of tasks) map.get(t.status)!.push(t);
    return map;
  }, [tasks]);

  const findContainer = (id: string): Status | undefined =>
    STATUSES.includes(id as Status) ? (id as Status) : byId.get(id)?.status;

  const onDragStart = (event: DragStartEvent) => {
    onDraggingChange(true);
    cardSound('pick');
    startStatusRef.current = byId.get(String(event.active.id))?.status ?? null;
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
        const rect = over.rect;
        confetti({
          particleCount: 140,
          spread: 80,
          startVelocity: 40,
          origin: {
            x: (rect.left + rect.width / 2) / window.innerWidth,
            y: (rect.top + rect.height / 2) / window.innerHeight,
          },
          colors: CONFETTI_COLORS,
        });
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
            tasks={byStatus.get(status)!}
            courseById={courseById}
            isOver={overColumn === status}
            collapsed={Boolean(collapsedColumns[status])}
            onToggleCollapsed={() =>
              setCollapsedColumns((c) => ({ ...c, [status]: !c[status] }))
            }
            onEdit={onEdit}
            onAddTask={onAddTask}
            actions={columnActions[status]}
          />
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <TaskCard task={activeTask} course={courseById.get(activeTask.courseId)} overlay />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
