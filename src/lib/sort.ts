import type { Task } from '../types';

/** Soonest deadline first; tasks without one last. */
export function byDeadline(a: Task, b: Task): number {
  if (a.deadline !== '' && b.deadline === '') return -1;
  if (a.deadline === '' && b.deadline !== '') return 1;
  if (a.deadline === '' && b.deadline === '') return 0;
  return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0;
}

/**
 * Table ordering: open tasks sorted by deadline ascending (tasks without a
 * deadline last), then the backlog, then done, then old.
 */
export function sortForTable(tasks: Task[]): Task[] {
  const open = tasks
    .filter((t) => t.status === 'todo' || t.status === 'in_progress')
    .sort(byDeadline);
  const backlog = tasks.filter((t) => t.status === 'backlog').sort(byDeadline);
  const done = tasks.filter((t) => t.status === 'done').sort(byDeadline);
  const old = tasks.filter((t) => t.status === 'old').sort(byDeadline);
  return [...open, ...backlog, ...done, ...old];
}
