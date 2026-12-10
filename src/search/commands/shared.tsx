import type { ReactNode } from 'react';
import { CardView } from '../../components/TaskCard';
import { t } from '../../i18n';
import { daysUntil, formatDeadline, relativeDeadline } from '../../lib/dates';
import { STATUS_LABELS, statusColor, type Task } from '../../types';
import type { Candidate } from '../args';
import type { SearchContext, SearchItem } from '../types';
import Dot from '../../components/Dot';
import CoursePill from '../../components/CoursePill';

/** "To do · due tomorrow"; just the status without a deadline, or once the task is closed. */
export function taskSubtitle(task: Task): string {
  const status = STATUS_LABELS[task.status];
  if (!task.deadline || task.status === 'done' || task.status === 'old') return status;
  const near = daysUntil(task.deadline) <= 7;
  return t('src.taskSub', { status, deadline: near ? relativeDeadline(task.deadline) : t('deadline.due', { date: formatDeadline(task.deadline) }) });
}

export const statusDot = (task: Task) => (
  <Dot size="lg" color={statusColor(task.status)} />
);

function courseTag(ctx: SearchContext, task: Task): ReactNode {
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

/** The suggestion row for a task candidate (status dot, title, `subtitle` or its status, course tag). */
export function taskSuggestion(
  ctx: SearchContext,
  c: Candidate,
  subtitle: (task: Task) => string = (task) => STATUS_LABELS[task.status]
): Pick<SearchItem, 'icon' | 'title'> & Partial<SearchItem> {
  const task = ctx.tasks.find((t) => t.id === c.pill.id);
  if (!task) return { icon: null, title: c.pill.label };
  return { icon: statusDot(task), title: task.title, subtitle: subtitle(task), meta: courseTag(ctx, task) };
}
