import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Course, Lecture, LectureKind } from '../types';
import { usePopoverAnchor } from '../lib/usePopover';
import {
  isSingleKind,
  KIND_LABELS,
  minutesOf,
  occurrenceName,
  type Occurrence,
  type OccurrenceValues,
} from '../lib/timetable';
import { formatDeadlineLong } from '../lib/dates';
import DatePicker from './DatePicker';
import Icon from './Icons';
import Select from './Select';
import Switch from './Switch';
import TimeField from './TimeField';

/** An occurrence of the timetable, or a new single event not added yet. */
export type SessionTarget = { occ: Occurrence } | { draft: Lecture };

interface Props {
  target: SessionTarget;
  anchor: HTMLElement;
  courses: Course[];
  courseById: Map<string, Course>;
  onClose: () => void;
  onSave: (occ: Occurrence, values: OccurrenceValues, scope: 'one' | 'future') => void;
  onRestore: (occ: Occurrence) => void;
  onSaveEvent: (lecture: Lecture, extra: Pick<OccurrenceValues, 'cancelled' | 'note'>) => void;
  onDelete: (lectureId: string) => void;
}

const WIDTH = 320;

/**
 * Click (or tap) a session: change this one occurrence (cancel, time, date,
 * room, note) or, for time and room, everything from now on. Single events
 * (exams, events) edit their slot directly, and a new one starts here as a
 * draft that is only added on Save.
 */
export default function SessionPopover(props: Props) {
  const { target, anchor, onClose } = props;
  const { triggerRef, popoverRef, position } = usePopoverAnchor(true, onClose, WIDTH);
  // The popover hangs off whatever opened it (a week block, an Agenda row, "+ Event").
  triggerRef.current = anchor as HTMLButtonElement;

  const single = 'draft' in target || isSingleKind(target.occ.lecture.kind);

  return createPortal(
    <div
      className="datepicker__popover session-pop"
      ref={popoverRef}
      role="dialog"
      aria-label="Session"
      style={position ?? { visibility: 'hidden' }}
    >
      {single ? <EventForm {...props} /> : <OccurrenceForm {...props} occ={(target as { occ: Occurrence }).occ} />}
    </div>,
    document.body
  );
}

function Head({ course, name, sub }: { course?: Course; name: string; sub: string }) {
  return (
    <header className="session-pop__head" style={{ '--course-color': course?.color ?? 'var(--faint)' } as CSSProperties}>
      <span className="session-pop__dot" />
      <div className="session-pop__title">
        <strong>{name}</strong>
        <small>{sub}</small>
      </div>
    </header>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="session-pop__field">
      <span>{label}</span>
      <div className="session-pop__control">{children}</div>
    </div>
  );
}

function OccurrenceForm({ occ, onSave, onRestore, onClose }: Props & { occ: Occurrence }) {
  const [values, setValues] = useState<OccurrenceValues>({
    date: occ.date,
    start: occ.start,
    end: occ.end,
    room: occ.room,
    cancelled: occ.cancelled,
    note: occ.note,
  });
  const [scope, setScope] = useState<'one' | 'future'>('one');
  const set = (patch: Partial<OccurrenceValues>) => setValues((v) => ({ ...v, ...patch }));
  const { lecture } = occ;
  const slotChanged = values.start !== lecture.start || values.end !== lecture.end || values.room.trim() !== lecture.room;
  const valid = minutesOf(values.end) > minutesOf(values.start) && !!values.date;
  const effectiveScope = slotChanged ? scope : 'one';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSave(occ, values, effectiveScope);
  };

  return (
    <form onSubmit={submit}>
      <Head
        course={occ.course}
        name={occurrenceName(occ)}
        sub={`${KIND_LABELS[lecture.kind]} · ${formatDeadlineLong(occ.plannedDate)} · ${lecture.start}–${lecture.end}${lecture.room ? ` · ${lecture.room}` : ''}`}
      />
      <div className="session-pop__row">
        <span>Cancelled</span>
        <Switch checked={values.cancelled} label="Cancelled" onChange={(cancelled) => set({ cancelled })} />
      </div>
      <Field label="Date">
        <DatePicker value={values.date} onChange={(date) => date && set({ date })} clearable={false} />
      </Field>
      <Field label="Time">
        <TimeField value={values.start} onChange={(start) => set({ start })} label="Start" />
        <span className="session-pop__dash">–</span>
        <TimeField value={values.end} onChange={(end) => set({ end })} label="End" />
      </Field>
      <Field label="Room">
        <input className="linkman__input" value={values.room} onChange={(e) => set({ room: e.target.value })} placeholder={lecture.room || 'Room'} />
      </Field>
      <Field label="Note">
        <input className="linkman__input" value={values.note} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. bring laptop" />
      </Field>
      {slotChanged && (
        <div className="session-pop__scope" role="radiogroup" aria-label="Apply time and room to">
          {(['one', 'future'] as const).map((s) => (
            <button
              type="button"
              key={s}
              role="radio"
              aria-checked={scope === s}
              className={`segmented__item${scope === s ? ' segmented__item--active' : ''}`}
              onClick={() => setScope(s)}
            >
              {s === 'one' ? 'This one' : 'From now on'}
            </button>
          ))}
        </div>
      )}
      {slotChanged && scope === 'future' && (
        <p className="session-pop__hint">Time and room change for this and every later session; earlier weeks keep theirs.</p>
      )}
      <footer className="session-pop__foot">
        {occ.change ? (
          <button type="button" className="btn btn--small" onClick={() => onRestore(occ)}>
            <Icon name="undo" size={13} />
            Restore original
          </button>
        ) : (
          <span />
        )}
        <div className="session-pop__actions">
          <button type="button" className="btn btn--small" onClick={onClose}>
            Close
          </button>
          <button type="submit" className="btn btn--small btn--primary" disabled={!valid}>
            Save
          </button>
        </div>
      </footer>
    </form>
  );
}

const SINGLE_KINDS: LectureKind[] = ['exam', 'event'];

function EventForm({ target, courses, courseById, onSaveEvent, onDelete, onClose }: Props) {
  const isNew = 'draft' in target;
  const occ = isNew ? null : target.occ;
  const initial = isNew ? target.draft : target.occ.lecture;
  const [lecture, setLecture] = useState<Lecture>(initial);
  const [cancelled, setCancelled] = useState(occ?.cancelled ?? false);
  const [note, setNote] = useState(occ?.note ?? '');
  const set = (patch: Partial<Lecture>) => setLecture((l) => ({ ...l, ...patch }));
  const date = lecture.schedule.type === 'dates' ? lecture.schedule.dates[0] ?? '' : '';
  const course = courseById.get(lecture.courseId);
  const valid = minutesOf(lecture.end) > minutesOf(lecture.start) && !!date;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onSaveEvent({ ...lecture, title: lecture.title?.trim() || undefined, room: lecture.room.trim() }, { cancelled, note });
  };

  return (
    <form onSubmit={submit}>
      <Head
        course={course}
        name={isNew ? `New ${KIND_LABELS[lecture.kind].toLowerCase()}` : occurrenceName({ lecture: initial, course: courseById.get(initial.courseId) })}
        sub={date ? formatDeadlineLong(date) : 'Pick a date'}
      />
      <div className="session-pop__scope" role="radiogroup" aria-label="Kind">
        {SINGLE_KINDS.map((kind) => (
          <button
            type="button"
            key={kind}
            role="radio"
            aria-checked={lecture.kind === kind}
            className={`segmented__item${lecture.kind === kind ? ' segmented__item--active' : ''}`}
            onClick={() => set({ kind })}
          >
            {KIND_LABELS[kind]}
          </button>
        ))}
      </div>
      <Field label="Title">
        <input
          className="linkman__input"
          value={lecture.title ?? ''}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={course ? course.name : 'What is it?'}
          autoFocus={isNew}
        />
      </Field>
      <Field label="Course">
        <Select
          compact
          value={lecture.courseId}
          options={[{ value: '', label: 'No course' }, ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color }))]}
          onChange={(courseId) => set({ courseId })}
        />
      </Field>
      <Field label="Date">
        <DatePicker value={date} onChange={(d) => d && set({ schedule: { type: 'dates', dates: [d] } })} clearable={false} />
      </Field>
      <Field label="Time">
        <TimeField value={lecture.start} onChange={(start) => set({ start })} label="Start" />
        <span className="session-pop__dash">–</span>
        <TimeField value={lecture.end} onChange={(end) => set({ end })} label="End" />
      </Field>
      <Field label="Room">
        <input className="linkman__input" value={lecture.room} onChange={(e) => set({ room: e.target.value })} placeholder="Room" />
      </Field>
      <Field label="Note">
        <input className="linkman__input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. calculator allowed" />
      </Field>
      {!isNew && (
        <div className="session-pop__row">
          <span>Cancelled</span>
          <Switch checked={cancelled} label="Cancelled" onChange={setCancelled} />
        </div>
      )}
      <footer className="session-pop__foot">
        {!isNew ? (
          <button type="button" className="btn btn--small btn--danger" onClick={() => onDelete(lecture.id)}>
            <Icon name="trash" size={13} />
            Delete
          </button>
        ) : (
          <span />
        )}
        <div className="session-pop__actions">
          <button type="button" className="btn btn--small" onClick={onClose}>
            Close
          </button>
          <button type="submit" className="btn btn--small btn--primary" disabled={!valid}>
            {isNew ? 'Add' : 'Save'}
          </button>
        </div>
      </footer>
    </form>
  );
}
