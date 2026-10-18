import { deadlineState } from '../../lib/dates';
import { toLocalISO, inDays } from '../../lib/dateParse';
import { STATUS_LABELS, type Task } from '../../types';
import type { SearchContext, SearchSource } from '../types';

/**
 * `overdue`, `today`, `this week`, `todo`, `doing`, `backlog`, `done`, `old`, `open`:
 * the number of matching tasks as a gray chip after the text, with the tasks
 * themselves listed below. Respects the course scope chip (ctx.tasks).
 */

interface Count {
  words: string[];
  title: string;
  match: (task: Task) => boolean;
}

const isOpen = (t: Task) => t.status === 'todo' || t.status === 'in_progress' || t.status === 'backlog';

const COUNTS: Count[] = [
  { words: ['overdue'], title: 'Overdue', match: (t) => deadlineState(t.deadline, t.status) === 'overdue' },
  {
    words: ['today', 'due today'],
    title: 'Due today',
    match: (t) => isOpen(t) && t.deadline === toLocalISO(new Date()),
  },
  {
    words: ['week', 'this week', 'due this week'],
    title: 'Due this week',
    match: (t) => isOpen(t) && !!t.deadline && t.deadline >= inDays(0) && t.deadline <= inDays(7),
  },
  { words: ['open', 'tasks'], title: 'Open tasks', match: isOpen },
  { words: ['todo', 'to do'], title: STATUS_LABELS.todo, match: (t) => t.status === 'todo' },
  { words: ['doing', 'in progress'], title: STATUS_LABELS.in_progress, match: (t) => t.status === 'in_progress' },
  { words: ['backlog', 'later', 'someday'], title: STATUS_LABELS.backlog, match: (t) => t.status === 'backlog' },
  { words: ['done'], title: STATUS_LABELS.done, match: (t) => t.status === 'done' },
  { words: ['old', 'archived'], title: STATUS_LABELS.old, match: (t) => t.status === 'old' },
];

function find(ctx: SearchContext) {
  const q = ctx.query.trim().toLowerCase().replace(/\s+/g, ' ');
  const count = COUNTS.find((c) => c.words.includes(q));
  return count ? { count, tasks: ctx.tasks.filter(count.match) } : null;
}

/** True when the query is one of the count keywords (the plain task search steps aside). */
export const isCountQuery = (ctx: SearchContext) => find(ctx) !== null;

const plural = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;

export const countsSource: SearchSource = {
  id: 'counts',
  chip: 'edit',
  title: (ctx) => find(ctx)?.count.title ?? 'Tasks',
  answer: (ctx) => {
    const hit = find(ctx);
    return hit ? plural(hit.tasks.length) : null;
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
          icon: <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />,
          title: task.title,
          subtitle: `${STATUS_LABELS[task.status]}${task.deadline ? ` · due ${task.deadline}` : ''}`,
          meta: course && <span className="finder__tag">{course.name}</span>,
          onSelect: () => ctx.actions.openTask(task),
        };
      });
  },
};
