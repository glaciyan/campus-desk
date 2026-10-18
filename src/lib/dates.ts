import { locale, t } from '../i18n';
import type { Status } from '../types';
import { fromISO } from './dateParse';

export type DeadlineState = 'none' | 'ok' | 'soon' | 'overdue';

export const DAY_MS = 86_400_000;

export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Whole days from today to a `yyyy-mm-dd` date (negative: past). */
export function daysUntil(deadline: string): number {
  return Math.round((fromISO(deadline).getTime() - startOfToday().getTime()) / DAY_MS);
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
  return fromISO(deadline).toLocaleDateString(locale(true), {
    day: 'numeric',
    month: 'short',
  });
}

export function relativeDeadline(deadline: string): string {
  const days = daysUntil(deadline);
  if (days === 0) return t('deadline.today');
  if (days === 1) return t('deadline.tomorrow');
  if (days > 1) return t('deadline.in', { count: days });
  return t('deadline.overdue', { count: -days });
}

export function formatDeadlineLong(deadline: string): string {
  if (!deadline) return '';
  return fromISO(deadline).toLocaleDateString(locale(true), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
