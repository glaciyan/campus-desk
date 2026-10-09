import type { Task } from '../types';

/**
 * Table ordering: open tasks sorted by deadline ascending (tasks without a
 * deadline last), done tasks always at the bottom.
 */
export function sortForTable(tasks: Task[]): Task[] {
  const hasDeadline = (t: Task) => t.deadline !== '';
  const byDeadline = (a: Task, b: Task) => {
    if (hasDeadline(a) && !hasDeadline(b)) return -1;
    if (!hasDeadline(a) && hasDeadline(b)) return 1;
    if (!hasDeadline(a) && !hasDeadline(b)) return 0;
    return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
  };
  const open = tasks
    .filter((t) => t.status === 'todo' || t.status === 'in_progress')
    .sort(byDeadline);
  const done = tasks.filter((t) => t.status === 'done').sort(byDeadline);
  const old = tasks.filter((t) => t.status === 'old').sort(byDeadline);
  return [...open, ...done, ...old];
}
