import { useMemo } from 'react';
import { t } from '../i18n';
import type { Course, Task } from '../types';
import { daysUntil, deadlineState, formatDeadline, type DeadlineState } from '../lib/dates';
import Dot from './Dot';
import Icon from './Icons';

interface Props {
  /** Tasks of the active semester. */
  tasks: Task[];
  courseById: Map<string, Course>;
  onOpenTask: (task: Task) => void;
  /** The icon rail: the Agenda shrinks to a count badge that opens the sidebar. */
  rail?: boolean;
  onExpand?: () => void;
}

/** The deadline in a few letters: overdue / today / tomorrow / in 3 days while due soon (as on a card), else "Oct 20". */
function deadlineLabel(deadline: string, state: DeadlineState): string {
  if (state === 'overdue') return t('deadline.short.overdue');
  if (state !== 'soon') return formatDeadline(deadline);
  const days = daysUntil(deadline);
  return days === 0 ? t('deadline.short.today') : days === 1 ? t('deadline.short.tomorrow') : t('deadline.in', { count: days });
}

/** The sidebar's Agenda, a daily glance: what is overdue, due today or in "Doing Today". Rows open the task. */
export default function TodayPanel({ tasks, courseById, onOpenTask, rail, onExpand }: Props) {
  const today = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'done' && t.status !== 'old')
      .map((t) => ({ task: t, state: deadlineState(t.deadline, t.status), days: t.deadline ? daysUntil(t.deadline) : null }))
      .map((r) => ({ ...r, overdue: r.state === 'overdue', dueToday: r.days === 0 }))
      .filter((r) => r.task.status === 'in_progress' || r.overdue || r.dueToday)
      // Overdue first, then due today, then the rest of Doing Today; by deadline within each.
      .sort(
        (a, b) =>
          Number(b.overdue) - Number(a.overdue) ||
          Number(b.dueToday) - Number(a.dueToday) ||
          (a.task.deadline || '9999').localeCompare(b.task.deadline || '9999')
      );
  }, [tasks]);

  if (rail) {
    const overdue = today.some((r) => r.overdue);
    const label = t('sidebar.agendaCount', { count: today.length });
    return (
      <button
        type="button"
        className="nav-item today__rail"
        aria-label={label}
        title={label}
        disabled={!onExpand}
        onClick={onExpand}
      >
        <Icon name="checklist" size={15} />
        {today.length > 0 && (
          <span className="today__badge" data-deadline={overdue ? 'overdue' : undefined}>
            {today.length > 99 ? '99+' : today.length}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="sidebar__label today">
      <p className="sidebar__section-title">{t('sidebar.agenda')}</p>
      {today.map(({ task, state }) => (
        <button type="button" key={task.id} className="nav-item today__item" onClick={() => onOpenTask(task)}>
          <Dot color={courseById.get(task.courseId)?.color ?? 'var(--faint)'} />
          <span className="today__text">{task.title}</span>
          {task.deadline && (
            <span className="today__tag" data-deadline={state}>
              {deadlineLabel(task.deadline, state)}
            </span>
          )}
        </button>
      ))}
      {today.length === 0 && <p className="sidebar__empty">{t('sidebar.nothingDue')}</p>}
    </div>
  );
}
