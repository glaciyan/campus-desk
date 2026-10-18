import { useEffect, useMemo, useState } from 'react';
import type { Course, Task } from '../types';
import { deadlineState, formatDeadline, type DeadlineState } from '../lib/dates';
import { toLocalISO } from '../lib/dateParse';
import { addDays, daysBetween, minutesOf, occurrenceShortName, occurrencesIn, type Occurrence, type Timetable } from '../lib/timetable';
import { sessionLabel, sessionStyle } from './Session';

interface Props {
  /** Tasks of the active semester. */
  tasks: Task[];
  courseById: Map<string, Course>;
  timetable: Timetable;
  onOpenTask: (task: Task) => void;
  onOpenSession: (occ: Occurrence, anchor: HTMLElement) => void;
}

/** How far ahead the Agenda looks for the next session day and for exams. */
const NEXT_DAY_WITHIN = 7;
const EXAMS_WITHIN = 14;

/** The time, refreshed every minute, so finished sessions leave the Agenda. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Sessions for the Agenda: today's that have not ended, else the next day
 * with sessions (within a week), plus exams in the next two weeks.
 */
function agendaSessions(timetable: Timetable, courseById: Map<string, Course>, now: Date): { occ: Occurrence; tag: string }[] {
  const today = toLocalISO(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const all = occurrencesIn(timetable, courseById, today, addDays(today, EXAMS_WITHIN));
  const todays = all.filter((o) => o.date === today && minutesOf(o.end) > minute);
  const nextDay = todays.length ? today : all.find((o) => o.date > today && daysBetween(today, o.date) <= NEXT_DAY_WITHIN)?.date;
  const day = all.filter((o) => o.date === nextDay && (o.date !== today || minutesOf(o.end) > minute));
  const exams = all.filter((o) => o.lecture.kind === 'exam' && o.date !== nextDay && !o.cancelled);
  const weekday = (date: string) =>
    daysBetween(today, date) === 1 ? 'Tomorrow' : new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
  return [
    ...day.map((occ) => ({ occ, tag: occ.date === today ? occ.start : `${weekday(occ.date)} ${occ.start}` })),
    ...exams.map((occ) => ({ occ, tag: `in ${daysBetween(today, occ.date)} days` })),
  ];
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
export default function TodayPanel({ tasks, courseById, timetable, onOpenTask, onOpenSession }: Props) {
  const now = useMinute();
  const sessions = useMemo(() => agendaSessions(timetable, courseById, now), [timetable, courseById, now]);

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
      {sessions.map(({ occ, tag }) => {
        const roomChanged = occ.room !== occ.plannedRoom;
        return (
          <button
            type="button"
            key={occ.key}
            className={`nav-item today__item today__session${occ.cancelled ? ' session--cancelled' : ''}`}
            data-kind={occ.lecture.kind}
            style={sessionStyle(occ)}
            aria-label={sessionLabel(occ)}
            onClick={(e) => onOpenSession(occ, e.currentTarget)}
          >
            <span className="nav-item__dot today__session-dot" />
            <span className="today__text">
              {occ.lecture.kind === 'exam' && 'Exam '}
              {occurrenceShortName(occ)}
              {occ.room && <span className={`today__room${roomChanged ? ' session__changed' : ''}`}> · {occ.room}</span>}
            </span>
            <span className="today__tag" data-kind={occ.lecture.kind}>
              {tag}
            </span>
          </button>
        );
      })}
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
      {today.length === 0 && sessions.length === 0 && <p className="sidebar__empty">Nothing due today.</p>}
    </div>
  );
}
