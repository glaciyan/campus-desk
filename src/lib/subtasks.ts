import type { Subtask, Task } from '../types';
import { uid } from '../seed';

/**
 * Subtask lists stay partitioned: open items first, then done ones (most
 * recently checked first), so both sections read straight from the array.
 */

export function newSubtask(title: string, done = false): Subtask {
  return { id: uid('s'), title, done };
}

/** Checked: joins the top of Done. Reopened or new: the end of the open items. */
export function toggleSubtask(list: Subtask[], id: string): Subtask[] {
  const item = list.find((s) => s.id === id);
  return item ? insertOpenEnd(list.filter((s) => s.id !== id), { ...item, done: !item.done }) : list;
}

export function addSubtask(list: Subtask[], title: string): Subtask[] {
  return insertOpenEnd(list, newSubtask(title));
}

function insertOpenEnd(list: Subtask[], item: Subtask): Subtask[] {
  const at = list.findIndex((s) => s.done);
  return at === -1 ? [...list, item] : [...list.slice(0, at), item, ...list.slice(at)];
}

/** `subtasks` as stored on a task: absent instead of empty. */
export function withSubtasks(task: Task, subtasks: Subtask[]): Task {
  const { subtasks: _old, ...rest } = task;
  return subtasks.length ? { ...rest, subtasks } : rest;
}

export function subtaskProgress(task: Task): { done: number; total: number } | null {
  const list = task.subtasks;
  if (!list?.length) return null;
  return { done: list.filter((s) => s.done).length, total: list.length };
}
