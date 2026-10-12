import { useMemo } from 'react';
import type { Course, Task } from '../types';
import { deadlineState, formatDeadline, type DeadlineState } from '../lib/dates';

interface Props {
  /** Tasks of the active semester. */
  tasks: Task[];
  courseById: Map<string, Course>;
  onOpenTask: (task: Task) => void;
}

/** Days from today to a yyyy-mm-dd deadline (local dates, like the cards). */
const daysUntil = (deadline: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${deadline}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
};

/** The deadline in a few letters: overdue / today / tomorrow / in 3 days while due soon (as on a card), else "Oct 20". */
function deadlineLabel(deadline: string, state: DeadlineState): string {
  if (state === 'overdue') return 'overdue';
  if (state !== 'soon') return formatDeadline(deadline);
  const days = daysUntil(deadline);
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** The sidebar's Agenda, a daily glance: what is overdue, due today or in "Doing Today". Rows open the task. */
export default function TodayPanel({ tasks, courseById, onOpenTask }: Props) {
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

  return (
    <div className="sidebar__label today">
      <p className="sidebar__section-title">Agenda</p>
      {today.map(({ task, state }) => (
        <button type="button" key={task.id} className="nav-item today__item" onClick={() => onOpenTask(task)}>
          <span className="nav-item__dot" style={{ background: courseById.get(task.courseId)?.color ?? 'var(--faint)' }} />
          <span className="today__text">{task.title}</span>
          {task.deadline && (
            <span className="today__tag" data-deadline={state}>
              {deadlineLabel(task.deadline, state)}
            </span>
          )}
        </button>
      ))}
      {today.length === 0 && <p className="sidebar__empty">Nothing due today.</p>}
    </div>
  );
}
