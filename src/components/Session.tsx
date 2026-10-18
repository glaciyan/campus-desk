import type { CSSProperties } from 'react';
import { KIND_LABELS, occurrenceName, occurrenceShortName, timeShift, type Occurrence } from '../lib/timetable';

/**
 * How a session shows what changed: struck through when cancelled, a moved
 * time as "14:15 (+15)", another room as "F 033 (was A 101)".
 */

export const sessionStyle = (occ: Occurrence) =>
  ({ '--course-color': occ.course?.color ?? 'var(--faint)' }) as CSSProperties;

export function SessionTime({ occ, withEnd = true }: { occ: Occurrence; withEnd?: boolean }) {
  const shift = occ.date === occ.plannedDate ? timeShift(occ.plannedStart, occ.start) : '';
  return (
    <span className="session__time">
      {occ.start}
      {withEnd && `–${occ.end}`}
      {shift && <span className="session__changed"> ({shift})</span>}
    </span>
  );
}

export function SessionRoom({ occ }: { occ: Occurrence }) {
  if (!occ.room && !occ.plannedRoom) return null;
  const moved = occ.room !== occ.plannedRoom;
  return (
    <span className="session__room">
      {moved ? <span className="session__changed">{occ.room || 'no room'}</span> : occ.room}
      {moved && occ.plannedRoom && <span className="session__was"> (was {occ.plannedRoom})</span>}
    </span>
  );
}

/** Lab, Exam, Event: a small badge (lectures are the default and get none). */
export function KindBadge({ occ }: { occ: Occurrence }) {
  if (occ.lecture.kind === 'lecture') return null;
  return (
    <span className="session__kind" data-kind={occ.lecture.kind}>
      {KIND_LABELS[occ.lecture.kind]}
    </span>
  );
}

export const sessionLabel = (occ: Occurrence) =>
  `${occurrenceName(occ)}, ${KIND_LABELS[occ.lecture.kind]}, ${occ.start} to ${occ.end}${occ.room ? `, room ${occ.room}` : ''}${occ.cancelled ? ', cancelled' : ''}`;

/** One session as a row (the calendar's day panel): opens its popover. */
export function SessionRow({ occ, onOpen, prefix }: { occ: Occurrence; onOpen: (occ: Occurrence, el: HTMLElement) => void; prefix?: string }) {
  return (
    <button
      type="button"
      className={`session-row${occ.cancelled ? ' session--cancelled' : ''}`}
      data-kind={occ.lecture.kind}
      style={sessionStyle(occ)}
      aria-label={sessionLabel(occ)}
      onClick={(e) => onOpen(occ, e.currentTarget)}
    >
      <span className="session-row__bar" />
      <span className="session-row__main">
        <span className="session-row__top">
          {prefix && <span className="session-row__prefix">{prefix}</span>}
          <SessionTime occ={occ} />
          <KindBadge occ={occ} />
        </span>
        <span className="session-row__name">{occurrenceName(occ)}</span>
        <span className="session-row__meta">
          <SessionRoom occ={occ} />
          {occ.note && <span className="session__note">{occ.note}</span>}
        </span>
      </span>
    </button>
  );
}

/** One session as a compact month-grid line: dot, time, short name. */
export function SessionLine({ occ }: { occ: Occurrence }) {
  return (
    <span
      className={`calendar__line${occ.cancelled ? ' session--cancelled' : ''}`}
      data-kind={occ.lecture.kind}
      style={sessionStyle(occ)}
      title={sessionLabel(occ)}
    >
      <span className="calendar__chip-dot" />
      <span className="calendar__line-time">{occ.start}</span>
      <span className="calendar__line-name">{occurrenceShortName(occ)}</span>
    </span>
  );
}

