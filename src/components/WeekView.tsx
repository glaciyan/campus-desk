import { useEffect, useState, type CSSProperties } from 'react';
import { useDroppable } from '@dnd-kit/core';
import type { Course, Task } from '../types';
import { addDays, isoWeekday, minutesOf, occurrenceShortName, type Occurrence } from '../lib/timetable';
import { DraggableChip } from './CalendarChip';
import { KindBadge, SessionRoom, SessionTime, sessionLabel, sessionStyle } from './Session';

interface Props {
  /** Monday of the week shown. */
  monday: string;
  todayKey: string;
  selected: string;
  tasksByDay: Map<string, Task[]>;
  occurrences: Occurrence[];
  courseById: Map<string, Course>;
  onPick: (day: string) => void;
  onEdit: (task: Task) => void;
  onOpenSession: (occ: Occurrence, el: HTMLElement) => void;
}

/** Pixels per hour of the time grid, kept in sync with .week__hour in index.css. */
const HOUR_PX = 52;
const DEFAULT_FROM = 8;
const DEFAULT_TO = 18;

/** Sessions of one day, each with its lane among the sessions it overlaps. */
function lanes(occs: Occurrence[]): { occ: Occurrence; lane: number; lanes: number }[] {
  const out: { occ: Occurrence; lane: number; lanes: number }[] = [];
  let cluster: typeof out = [];
  let clusterEnd = -1;
  const flush = () => {
    const count = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) out.push({ ...c, lanes: count });
    cluster = [];
  };
  for (const occ of [...occs].sort((a, b) => a.start.localeCompare(b.start))) {
    const start = minutesOf(occ.start);
    if (start >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    // The first lane whose last session ended before this one starts.
    const lane = Array.from({ length: cluster.length + 1 }, (_, i) => i).find(
      (i) => !cluster.some((c) => c.lane === i && minutesOf(c.occ.end) > start)
    )!;
    cluster.push({ occ, lane, lanes: 0 });
    clusterEnd = Math.max(clusterEnd, minutesOf(occ.end));
  }
  flush();
  return out;
}

/** The current minute, refreshed every minute (for the "now" line). */
function useNowMinutes(): number {
  const read = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };
  const [now, setNow] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setNow(read()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * The calendar's week mode: Mon–Fri (Sat/Sun too when something falls on
 * them), tasks due that day as all-day chips on top (drag them to another
 * day), sessions in a time grid below.
 */
export default function WeekView({
  monday,
  todayKey,
  selected,
  tasksByDay,
  occurrences,
  courseById,
  onPick,
  onEdit,
  onOpenSession,
}: Props) {
  const nowMinutes = useNowMinutes();
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const weekend = week.slice(5).some((d) => occurrences.some((o) => o.date === d) || (tasksByDay.get(d)?.length ?? 0) > 0);
  const days = weekend ? week : week.slice(0, 5);

  const from = Math.min(DEFAULT_FROM, ...occurrences.map((o) => Math.floor(minutesOf(o.start) / 60)));
  const to = Math.max(DEFAULT_TO, ...occurrences.map((o) => Math.ceil(minutesOf(o.end) / 60)));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const top = (minutes: number) => ((minutes - from * 60) / 60) * HOUR_PX;

  return (
    <div className="week" style={{ '--week-days': days.length } as CSSProperties}>
      <div className="week__grid">
        <div className="week__corner" />
        {days.map((d) => (
          <DayHead key={d} day={d} isToday={d === todayKey} isSelected={d === selected} onPick={() => onPick(d)} />
        ))}

        <div className="week__allday-label">Due</div>
        {days.map((d) => (
          <AllDay key={d} day={d} tasks={tasksByDay.get(d) ?? []} courseById={courseById} isSelected={d === selected} onEdit={onEdit} />
        ))}

        <div className="week__hours" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h) => (
            <span key={h} className="week__hour-label" style={{ top: top(h * 60) }}>
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        {days.map((d) => (
          <div
            key={d}
            className={`week__col${d === selected ? ' week__col--selected' : ''}${isoWeekday(d) > 5 ? ' week__col--weekend' : ''}`}
            style={{ height: hours.length * HOUR_PX }}
            onClick={(e) => e.target === e.currentTarget && onPick(d)}
          >
            {hours.map((h) => (
              <span key={h} className="week__line" style={{ top: top(h * 60) }} />
            ))}
            {lanes(occurrences.filter((o) => o.date === d)).map(({ occ, lane, lanes: count }) => {
              const start = minutesOf(occ.start);
              const height = Math.max(22, top(minutesOf(occ.end)) - top(start) - 2);
              return (
                <button
                  type="button"
                  key={occ.key}
                  className={`week__session${occ.cancelled ? ' session--cancelled' : ''}${height < 44 ? ' week__session--short' : ''}`}
                  data-kind={occ.lecture.kind}
                  style={{
                    ...sessionStyle(occ),
                    top: top(start) + 1,
                    height,
                    left: `calc(${(lane / count) * 100}% + 2px)`,
                    width: `calc(${100 / count}% - 4px)`,
                  }}
                  aria-label={sessionLabel(occ)}
                  onClick={(e) => onOpenSession(occ, e.currentTarget)}
                >
                  <span className="week__session-name">
                    {occurrenceShortName(occ)} <KindBadge occ={occ} />
                  </span>
                  <SessionTime occ={occ} />
                  <SessionRoom occ={occ} />
                  {occ.note && <span className="session__note">{occ.note}</span>}
                </button>
              );
            })}
            {d === todayKey && nowMinutes >= from * 60 && nowMinutes <= to * 60 && (
              <span className="week__now" style={{ top: top(nowMinutes) }} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayHead({ day, isToday, isSelected, onPick }: { day: string; isToday: boolean; isSelected: boolean; onPick: () => void }) {
  const date = new Date(`${day}T00:00:00`);
  return (
    <button
      type="button"
      className={`week__day${isToday ? ' week__day--today' : ''}${isSelected ? ' week__day--selected' : ''}`}
      aria-pressed={isSelected}
      onClick={onPick}
    >
      <span className="week__weekday">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
      <span className="week__num">{date.getDate()}</span>
    </button>
  );
}

function AllDay({
  day,
  tasks,
  courseById,
  isSelected,
  onEdit,
}: {
  day: string;
  tasks: Task[];
  courseById: Map<string, Course>;
  isSelected: boolean;
  onEdit: (task: Task) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  return (
    <div ref={setNodeRef} className={`week__allday${isOver ? ' week__allday--over' : ''}${isSelected ? ' week__allday--selected' : ''}`}>
      {tasks.map((t) => (
        <DraggableChip key={t.id} task={t} course={courseById.get(t.courseId)} onPick={() => onEdit(t)} />
      ))}
    </div>
  );
}
