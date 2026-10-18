import type { Subtask, Task } from '../types';
import { uid } from '../seed';

/**
 * Subtask list helpers. The list stays partitioned: open items first (in the
 * user's order), then done ones (most recently checked first), so the dialog
 * and the card read both sections straight from the array.
 */

export function newSubtask(title: string, done = false): Subtask {
  return { id: uid('s'), title, done };
}

/** Checked: joins the top of Done. Reopened: back at the end of the open items. */
export function toggleSubtask(list: Subtask[], id: string): Subtask[] {
  const item = list.find((s) => s.id === id);
  if (!item) return list;
  const flipped = { ...item, done: !item.done };
  const rest = list.filter((s) => s.id !== id);
  const firstDone = rest.findIndex((s) => s.done);
  const at = firstDone === -1 ? rest.length : firstDone;
  return [...rest.slice(0, at), flipped, ...rest.slice(at)];
}

/** New open items go after the last open one; done ones (from a paste) on top of Done. */
export function addSubtasks(list: Subtask[], items: Subtask[]): Subtask[] {
  const open = list.filter((s) => !s.done);
  const done = list.filter((s) => s.done);
  return [...open, ...items.filter((s) => !s.done), ...items.filter((s) => s.done), ...done];
}

export function renameSubtask(list: Subtask[], id: string, title: string): Subtask[] {
  return list.map((s) => (s.id === id ? { ...s, title } : s));
}

export function removeSubtask(list: Subtask[], id: string): Subtask[] {
  return list.filter((s) => s.id !== id);
}

/** Moves an open item onto another open item's place (drag & drop). */
export function moveSubtask(list: Subtask[], id: string, overId: string): Subtask[] {
  const from = list.findIndex((s) => s.id === id);
  const to = list.findIndex((s) => s.id === overId);
  if (from === -1 || to === -1 || from === to || list[from].done || list[to].done) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Reads checklist lines ("- [ ] Read ch. 3", "[x] Exercise 1", "• Notes") into
 * titles and done flags; used for pasting several lines and for import.
 */
export function parseSubtaskLine(line: string): { title: string; done: boolean } | null {
  let text = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
  let done = false;
  const box = text.match(/^\[([ xX]?)\]\s*/);
  if (box) {
    done = box[1].toLowerCase() === 'x';
    text = text.slice(box[0].length);
  }
  text = text.trim();
  return text ? { title: text, done } : null;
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
