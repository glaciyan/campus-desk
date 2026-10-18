import type { CSSProperties } from 'react';
import { useDraggable } from '@dnd-kit/core';
import type { Course, Task } from '../types';

/** What a calendar drag carries: the task, and whether a chip or a panel card is moving. */
export type DragKind = 'chip' | 'card';
export type DragData = { taskId: string; kind: DragKind };

interface ChipProps {
  task: Task;
  course?: Course;
  overlay?: boolean;
}

/** A task as one line on a day: course dot and title. */
export function Chip({ task, course, overlay }: ChipProps) {
  return (
    <span
      className={`calendar__chip${overlay ? ' calendar__chip--overlay' : ''}`}
      data-status={task.status}
      style={course ? ({ '--course-color': course.color } as CSSProperties) : undefined}
    >
      <span className="calendar__chip-dot" />
      <span className="calendar__chip-title">{task.title}</span>
    </span>
  );
}

/** A chip that drags to another day (moving the deadline); a click runs `onPick`. */
export function DraggableChip({ task, course, onPick }: ChipProps & { onPick: () => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `chip:${task.id}`,
    data: { taskId: task.id, kind: 'chip' } satisfies DragData,
  });
  return (
    <span
      ref={setNodeRef}
      className={`calendar__chip-slot${isDragging ? ' calendar__chip-slot--dragging' : ''}`}
      onClick={onPick}
      {...listeners}
    >
      <Chip task={task} course={course} />
    </span>
  );
}
