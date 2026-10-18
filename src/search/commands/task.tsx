import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { createTask } from '../../lib/tasks';
import { STATUS_LABELS } from '../../types';
import { dateLabel } from '../tokens';
import type { Command, Param, SearchContext } from '../types';
import { runSlots, type Values } from './slots';

/**
 * `[task] [Title] ⇥ [course] ⇥ [date]`
 *
 * Each argument is a slot: the open one is an input pill with the caret in
 * it, Tab commits it and opens the next (an empty optional slot is skipped).
 * Enter creates the task at once with what the preview shows: the open slot's
 * text resolves to its top suggestion. New tasks start as To do, or in the
 * column whose "Add task" opened the bar (`newTaskStatus`).
 */

const PARAMS: Param[] = [
  { name: 'title', kind: 'text', placeholder: 'Title' },
  { name: 'course', kind: 'course', placeholder: 'course', optional: true },
  { name: 'date', kind: 'date', placeholder: 'date', optional: true },
];

function resolve(ctx: SearchContext, get: Values) {
  const coursePill = get('course');
  return {
    title: (get('title')?.label ?? '').replace(/\s+/g, ' ').trim(),
    course: coursePill ? ctx.courseById.get(coursePill.id) ?? null : ctx.scope,
    deadline: get('date')?.id ?? '',
  };
}

export const taskCommand: Command = {
  id: 'task',
  aliases: ['task'],
  title: 'Create a task',
  usage: 'Title ⇥ course ⇥ date',
  icon: 'plus',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: 'Create',
      preview(get, problem) {
        const { title, course, deadline } = resolve(ctx, get);
        const status = ctx.newTaskStatus ?? 'todo';
        const note = problem || (title ? '' : 'type a title') || (course ? '' : 'no course');
        return {
          key: 'create',
          score: 1,
          icon: <Icon name="plus" size={15} />,
          title: title ? `Create task “${title}”` : 'Create a task',
          preview: (
            <span className="finder__preview">
              <span className="finder__preview-label">
                New task · {STATUS_LABELS[status]}
                {note && <> · {note}</>}
              </span>
              <CardView
                course={course ?? undefined}
                task={createTask({ id: 'preview', title: title || 'Title', deadline, courseId: course?.id ?? '', status })}
              />
            </span>
          ),
          chip: 'create',
          onSelect: () => ctx.actions.createTask({ title, courseId: course?.id ?? '', deadline, status }),
        };
      },
      suggestion(c) {
        return {
          icon:
            c.pill.kind === 'date' ? (
              <Icon name="calendar" size={15} />
            ) : (
              <span className="finder__dot finder__dot--lg" style={{ background: c.pill.color }} />
            ),
          title: c.pill.label,
          subtitle: c.pill.kind === 'date' ? `due ${dateLabel(c.pill.id)}` : 'course',
        };
      },
    }),
};
