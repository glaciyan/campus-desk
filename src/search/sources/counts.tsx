import { t } from '../../i18n';
import { deadlineState } from '../../lib/dates';
import { toLocalISO, inDays } from '../../lib/dateParse';
import { STATUS_LABELS, type Task } from '../../types';
import { statusDot } from '../commands/shared';
import type { SearchContext, SearchSource } from '../types';

/**
 * `overdue`, `today`, `this week`, `todo`, `doing`, `backlog`, `done`, `old`, `open`:
 * the number of matching tasks as a gray chip after the text, with the tasks
 * themselves listed below. Respects the course scope chip (ctx.tasks).
 */

interface Count {
  /** Whole-query keywords, English and German. */
  words: string[];
  title: () => string;
  match: (task: Task) => boolean;
}

const isOpen = (t: Task) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'backlog';

const COUNTS: Count[] = [
  { words: ['overdue', 'überfällig', 'ueberfaellig'], title: () => t('src.overdue'), match: (task) => deadlineState(task.deadline, task.status) === 'overdue' },
  {
    words: ['today', 'due today', 'heute', 'heute fällig'],
    title: () => t('src.dueToday'),
    match: (task) => isOpen(task) && task.deadline === toLocalISO(new Date()),
  },
  {
    words: ['week', 'this week', 'due this week', 'woche', 'diese woche', 'diese woche fällig'],
    title: () => t('src.dueWeek'),
    match: (task) => isOpen(task) && !!task.deadline && task.deadline >= inDays(0) && task.deadline <= inDays(7),
  },
  { words: ['open', 'tasks', 'offen', 'aufgaben'], title: () => t('src.openTasks'), match: isOpen },
  { words: ['todo', 'to do', 'to-do'], title: () => STATUS_LABELS.todo, match: (task) => task.status === 'todo' },
  { words: ['doing', 'in progress', 'in arbeit', 'läuft'], title: () => STATUS_LABELS.in_progress, match: (task) => task.status === 'in_progress' },
  { words: ['backlog', 'later', 'someday', 'später'], title: () => STATUS_LABELS.backlog, match: (task) => task.status === 'backlog' },
  { words: ['done', 'erledigt', 'fertig'], title: () => STATUS_LABELS.done, match: (task) => task.status === 'done' },
  { words: ['old', 'archived', 'archiv', 'archiviert', 'alt'], title: () => STATUS_LABELS.old, match: (task) => task.status === 'old' },
];

function find(ctx: SearchContext) {
  const q = ctx.query.trim().toLowerCase().replace(/\s+/g, ' ');
  const count = COUNTS.find((c) => c.words.includes(q));
  return count ? { count, tasks: ctx.tasks.filter(count.match) } : null;
}

/** True when the query is one of the count keywords (the plain task search steps aside). */
export const isCountQuery = (ctx: SearchContext) => find(ctx) !== null;

export const countsSource: SearchSource = {
  id: 'counts',
  get chip() {
    return t('chip.edit');
  },
  title: (ctx) => find(ctx)?.count.title() ?? t('src.tasks'),
  answer: (ctx) => {
    const hit = find(ctx);
    return hit ? t('count.tasks', { count: hit.tasks.length }) : null;
  },
  search(ctx) {
    const hit = find(ctx);
    if (!hit) return [];
    return [...hit.tasks]
      .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))
      .slice(0, 8)
      .map((task) => {
        const course = ctx.courseById.get(task.courseId);
        return {
          key: task.id,
          score: 1,
          icon: statusDot(task),
          title: task.title,
          subtitle: task.deadline ? t('src.taskSub', { status: STATUS_LABELS[task.status], date: task.deadline }) : STATUS_LABELS[task.status],
          meta: course && <span className="finder__tag">{course.name}</span>,
          onSelect: () => ctx.actions.openTask(task),
        };
      });
  },
};
