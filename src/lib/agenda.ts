import type { Task } from '../types';
import { daysUntil } from './dates';

export type AgendaKey = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';
export interface AgendaGroup {
  key: AgendaKey;
  tasks: Task[];
}

const KEYS: AgendaKey[] = ['overdue', 'today', 'tomorrow', 'week', 'later'];

function keyOf(task: Task): AgendaKey | null {
  if (task.status === 'done' || task.status === 'old') return null;
  const days = task.deadline ? daysUntil(task.deadline) : null;
  // Picked for today, so that is where it is, however late.
  if (task.status === 'in_progress' || days === 0) return 'today';
  if (days === null) return null;
  if (days < 0) return 'overdue';
  return days === 1 ? 'tomorrow' : days <= 7 ? 'week' : 'later';
}

/**
 * The phone's Agenda: open tasks that are overdue, due or picked for today
 * (Doing Today), and every later deadline, by how far off it is. Undated
 * tasks nobody picked are left out. By deadline within a group; no empty groups.
 */
export function agendaGroups(tasks: Task[]): AgendaGroup[] {
  const groups = new Map<AgendaKey, Task[]>(KEYS.map((key) => [key, []]));
  for (const task of tasks) {
    const key = keyOf(task);
    if (key) groups.get(key)!.push(task);
  }
  return KEYS.map((key) => ({
    key,
    tasks: groups.get(key)!.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999')),
  })).filter((g) => g.tasks.length > 0);
}
