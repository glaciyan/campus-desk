import type { ReactNode } from 'react';
import { CardView } from '../../components/TaskCard';
import { statusColor, type Task } from '../../types';
import type { SearchContext } from '../types';
import Dot from '../../components/Dot';
import CoursePill from '../../components/CoursePill';

export const statusDot = (task: Task) => (
  <Dot size="lg" color={statusColor(task.status)} />
);

export function courseTag(ctx: SearchContext, task: Task): ReactNode {
  const course = ctx.courseById.get(task.courseId);
  return (
    course && (
      <CoursePill color={course.color} className="finder__course">
        {course.name}
      </CoursePill>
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
