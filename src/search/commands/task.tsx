import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { createTask } from '../../lib/tasks';
import { STATUS_LABELS } from '../../types';
import { dateLabel } from '../tokens';
import type { Command, Param, SearchContext } from '../types';
import { makeParam, runSlots, type Values } from './slots';
import Dot from '../../components/Dot';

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
  makeParam('title', 'text', 'param.title'),
  makeParam('course', 'course', 'param.course', true),
  makeParam('date', 'date', 'param.date', true),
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
  aliases: ['task', 'aufgabe'],
  get title() {
    return t('cmd.task.title');
  },
  get usage() {
    return t('cmd.task.usage');
  },
  icon: 'plus',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: t('cmd.task.group'),
      preview(get, problem) {
        const { title, course, deadline } = resolve(ctx, get);
        const status = ctx.newTaskStatus ?? 'todo';
        const note = problem || (title ? '' : t('cmd.task.typeTitle')) || (course ? '' : t('cmd.task.noCourse'));
        return {
          key: 'create',
          score: 1,
          icon: <Icon name="plus" size={15} />,
          title: title ? t('cmd.task.create', { title }) : t('cmd.task.createEmpty'),
          preview: (
            <span className="finder__preview">
              <span className="finder__preview-label">
                {t('cmd.task.newIn', { status: STATUS_LABELS[status] })}
                {note && <> · {note}</>}
              </span>
              <CardView
                course={course ?? undefined}
                task={createTask({ id: 'preview', title: title || t('param.title'), deadline, courseId: course?.id ?? '', status })}
              />
            </span>
          ),
          chip: t('chip.create'),
          onSelect: () => ctx.actions.createTask({ title, courseId: course?.id ?? '', deadline, status }),
        };
      },
      suggestion(c) {
        return {
          icon:
            c.pill.kind === 'date' ? (
              <Icon name="calendar" size={15} />
            ) : (
              <Dot size="lg" color={c.pill.color} />
            ),
          title: c.pill.label,
          subtitle: c.pill.kind === 'date' ? t('deadline.due', { date: dateLabel(c.pill.id) }) : t('cmd.task.course'),
        };
      },
    }),
};
