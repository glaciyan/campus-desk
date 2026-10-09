import type { Status } from '../types';

export type DeadlineState = 'none' | 'ok' | 'soon' | 'overdue';

const DAY_MS = 86_400_000;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysUntil(deadline: string): number {
  const due = new Date(`${deadline}T00:00:00`);
  return Math.round((due.getTime() - startOfToday().getTime()) / DAY_MS);
}

export function deadlineState(deadline: string, status: Status): DeadlineState {
  if (!deadline || status === 'done' || status === 'old') return 'none';
  const days = daysUntil(deadline);
  if (days < 0) return 'overdue';
  if (days <= 3) return 'soon';
  return 'ok';
}

export function formatDeadline(deadline: string): string {
  if (!deadline) return '';
  return new Date(`${deadline}T00:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

export function relativeDeadline(deadline: string): string {
  const days = daysUntil(deadline);
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  if (days > 1) return `in ${days} days`;
  if (days === -1) return '1 day overdue';
  return `${-days} days overdue`;
}

export function formatDeadlineLong(deadline: string): string {
  if (!deadline) return '';
  return new Date(`${deadline}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
