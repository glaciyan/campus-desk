import type { CSSProperties, ReactNode } from 'react';
import { CardView } from '../../components/TaskCard';
import type { Task } from '../../types';
import type { SearchContext } from '../types';

export const statusDot = (task: Task) => (
  <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />
);

export function courseTag(ctx: SearchContext, task: Task): ReactNode {
  const course = ctx.courseById.get(task.courseId);
  return (
    course && (
      <span className="card__course finder__course" style={{ '--course-color': course.color } as CSSProperties}>
        {course.name}
      </span>
    )
  );
}

/** A task card with a line above it saying what will happen. */
export function taskPreview(ctx: SearchContext, task: Task, label: string, patch?: Partial<Task>) {
  return (
    <span className="finder__preview">
      <span className="finder__preview-label">{label}</span>
      <CardView task={{ ...task, ...patch }} course={ctx.courseById.get(task.courseId)} />
    </span>
  );
}
