import type { AppData, Course, Lecture, LectureChange, LectureKind, Semester } from '../types';
import { toLocalISO } from './dateParse';

/**
 * The timetable: lecture slots (`AppData.lectures`) and changes to single
 * occurrences (`AppData.lectureChanges`). Occurrences are computed here for a
 * date range and never stored; each carries its planned and its effective
 * values so the UI can show what changed. All dates are yyyy-mm-dd, all times
 * 'HH:MM', local.
 */

export const KIND_LABELS: Record<LectureKind, string> = {
  lecture: 'Lecture',
  lab: 'Lab',
  exam: 'Exam',
  event: 'Event',
};

/** Single events (one date, not a series): exams and other events. */
export const isSingleKind = (kind: LectureKind) => kind === 'exam' || kind === 'event';

export interface Occurrence {
  /** `lectureId@plannedDate`: the occurrence's identity, also the id of its change. */
  key: string;
  lecture: Lecture;
  course?: Course;
  plannedDate: string;
  date: string;
  plannedStart: string;
  start: string;
  plannedEnd: string;
  end: string;
  plannedRoom: string;
  room: string;
  cancelled: boolean;
  note: string;
  change?: LectureChange;
}

/** What the popover edits: an occurrence's effective values. */
export type OccurrenceValues = Pick<Occurrence, 'date' | 'start' | 'end' | 'room' | 'cancelled' | 'note'>;

// --- dates and times ---

const pad = (n: number) => String(n).padStart(2, '0');

export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDays(key: string, n: number): string {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toLocalISO(d);
}

/** Whole days from a to b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

/** Monday = 1 … Sunday = 7. */
export function isoWeekday(key: string): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  return (((fromKey(key).getDay() + 6) % 7) + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

/** The Monday of the week a date is in. */
export const weekStart = (key: string) => addDays(key, 1 - isoWeekday(key));

/** "9", "915", "9:15", "14.15", "9h" → "09:15"; null when it is not a time. */
export function parseTime(text: string): string | null {
  const t = text.trim().toLowerCase().replace(/\s*(h|uhr)$/, '');
  let h: number;
  let m = 0;
  const sep = /^(\d{1,2})[:.](\d{2})$/.exec(t);
  if (sep) {
    h = Number(sep[1]);
    m = Number(sep[2]);
  } else if (/^\d{1,2}$/.test(t)) {
    h = Number(t);
  } else if (/^\d{3,4}$/.test(t)) {
    h = Number(t.slice(0, -2));
    m = Number(t.slice(-2));
  } else {
    return null;
  }
  if (h > 23 || m > 59) return null;
  return `${pad(h)}:${pad(m)}`;
}

/** Minutes since midnight of an 'HH:MM' time. */
export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** How far a time moved: "+15", "−30", "+1h". '' when it did not. */
export function timeShift(planned: string, actual: string): string {
  const diff = minutesOf(actual) - minutesOf(planned);
  if (diff === 0) return '';
  const abs = Math.abs(diff);
  const text = abs % 60 === 0 ? `${abs / 60}h` : abs > 60 ? `${Math.floor(abs / 60)}h${pad(abs % 60)}` : String(abs);
  return `${diff > 0 ? '+' : '−'}${text}`;
}

const inRange = (key: string, from: string, to: string) => key >= from && key <= to;

// --- names ---

/** A course in a few letters: its first alias, a short name as is, else its initials ("Datenbanken" → "DB" via tags). */
export function shortCourseName(course: Course): string {
  const alias = (course.tags ?? '').split(/[\s,]+/).find(Boolean);
  if (alias) return alias.toUpperCase().length <= 6 ? alias.toUpperCase() : alias;
  const name = course.name.trim();
  if (name.length <= 8) return name;
  const words = name.split(/[\s-]+/).filter((w) => /^[\p{L}\d]/u.test(w));
  return words.length > 1 ? words.map((w) => w[0].toUpperCase()).join('') : name.slice(0, 8);
}

/** What a session is called on a compact line: its title, else its course's short name, else its kind. */
export function occurrenceShortName(occ: Pick<Occurrence, 'lecture' | 'course'>): string {
  return occ.lecture.title?.trim() || (occ.course ? shortCourseName(occ.course) : KIND_LABELS[occ.lecture.kind]);
}

/** The full name: title or course name. */
export function occurrenceName(occ: Pick<Occurrence, 'lecture' | 'course'>): string {
  return occ.lecture.title?.trim() || occ.course?.name || KIND_LABELS[occ.lecture.kind];
}

// --- expansion ---

/** The dates a slot is planned on within [from, to], before changes and holidays. */
export function plannedDates(lecture: Lecture, semester: Semester | undefined, from: string, to: string): string[] {
  const schedule = lecture.schedule;
  if (schedule.type === 'dates') return schedule.dates.filter((d) => inRange(d, from, to)).sort();
  if (!schedule.from) return [];
  const step = 7 * schedule.everyWeeks;
  const first = addDays(schedule.from, (schedule.weekday - isoWeekday(schedule.from) + 7) % 7);
  const last = [schedule.until || semester?.end || '9999-12-31', to].sort()[0];
  const skip = Math.max(0, Math.ceil(daysBetween(first, from) / step));
  const out: string[] = [];
  for (let d = addDays(first, skip * step); d <= last; d = addDays(d, step)) out.push(d);
  return out;
}

const isPlannedOn = (lecture: Lecture, semester: Semester | undefined, date: string) =>
  plannedDates(lecture, semester, date, date).length > 0;

export function inHoliday(semester: Semester | undefined, date: string): boolean {
  return (semester?.holidays ?? []).some((h) => h.start && inRange(date, h.start, h.end || h.start));
}

function occurrence(lecture: Lecture, course: Course | undefined, date: string, change: LectureChange | undefined): Occurrence {
  return {
    key: `${lecture.id}@${date}`,
    lecture,
    course,
    plannedDate: date,
    date: change?.moveTo || date,
    plannedStart: lecture.start,
    start: change?.start || lecture.start,
    plannedEnd: lecture.end,
    end: change?.end || lecture.end,
    plannedRoom: lecture.room,
    room: change?.room ?? lecture.room,
    cancelled: !!change?.cancelled,
    note: change?.note ?? '',
    change,
  };
}

export const byTime = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.end.localeCompare(b.end);

/**
 * Every occurrence whose effective date is in [from, to]: the semester's
 * slots expanded by their schedules, changes applied (a moved session shows
 * on its new date only), holidays removed. Sorted by date and time.
 */
export function expandOccurrences(
  lectures: Lecture[],
  changes: LectureChange[],
  semester: Semester | undefined,
  courseById: Map<string, Course>,
  from: string,
  to: string
): Occurrence[] {
  const changeByKey = new Map(changes.map((c) => [`${c.lectureId}@${c.date}`, c]));
  const lectureById = new Map(lectures.map((l) => [l.id, l]));
  const out: Occurrence[] = [];
  for (const lecture of lectures) {
    const course = courseById.get(lecture.courseId);
    for (const date of plannedDates(lecture, semester, from, to)) {
      const occ = occurrence(lecture, course, date, changeByKey.get(`${lecture.id}@${date}`));
      if (inRange(occ.date, from, to)) out.push(occ);
    }
  }
  // Sessions moved into the range from a planned date outside it.
  for (const change of changes) {
    const lecture = lectureById.get(change.lectureId);
    if (!lecture || !change.moveTo || inRange(change.date, from, to) || !inRange(change.moveTo, from, to)) continue;
    if (!isPlannedOn(lecture, semester, change.date)) continue;
    out.push(occurrence(lecture, courseById.get(lecture.courseId), change.date, change));
  }
  return out.filter((o) => !inHoliday(semester, o.date)).sort(byTime);
}

// --- mutations (pure; Workspace applies them through update()) ---

/**
 * Sets one occurrence's effective values ("this one"). Only what differs from
 * the slot is stored; a change that differs in nothing is removed. Its id is
 * the occurrence key, so two devices editing one session clash as they should.
 */
export function changeOccurrence(d: AppData, lectureId: string, plannedDate: string, values: OccurrenceValues | null): AppData {
  const lecture = (d.lectures ?? []).find((l) => l.id === lectureId);
  const others = (d.lectureChanges ?? []).filter((c) => !(c.lectureId === lectureId && c.date === plannedDate));
  const existing = (d.lectureChanges ?? []).find((c) => c.lectureId === lectureId && c.date === plannedDate);
  if (!lecture) return d;
  const change: LectureChange = { id: existing?.id ?? `${lectureId}@${plannedDate}`, lectureId, date: plannedDate };
  if (values) {
    if (values.cancelled) change.cancelled = true;
    if (values.date && values.date !== plannedDate) change.moveTo = values.date;
    if (values.start && values.start !== lecture.start) change.start = values.start;
    if (values.end && values.end !== lecture.end) change.end = values.end;
    if (values.room.trim() !== lecture.room) change.room = values.room.trim();
    if (values.note.trim()) change.note = values.note.trim();
  }
  const empty = Object.keys(change).length === 3;
  if (empty && !existing) return d;
  const list = d.lectureChanges ?? [];
  const at = list.findIndex((c) => c === existing);
  if (empty) return { ...d, lectureChanges: others };
  return {
    ...d,
    lectureChanges: at >= 0 ? list.map((c, i) => (i === at ? change : c)) : [...list, change],
  };
}

/** The slot fields "from now on" can change. */
export type LecturePatch = Partial<Pick<Lecture, 'start' | 'end' | 'room'>>;

/**
 * "From now on": the slot ends the day before `fromDate` and a copy with the
 * patch takes over from that day, so past weeks keep their old room and time.
 * A dates schedule hands its remaining dates to the copy. Changes on the
 * copy's dates follow it. `newId` comes from the caller so applying the same
 * update twice (undo's preview, StrictMode) gives the same result.
 */
export function splitLecture(d: AppData, lectureId: string, fromDate: string, patch: LecturePatch, newId: string): AppData {
  const lectures = d.lectures ?? [];
  const at = lectures.findIndex((l) => l.id === lectureId);
  if (at < 0) return d;
  const old = lectures[at];
  const schedule = old.schedule;
  const takesAll =
    schedule.type === 'weekly'
      ? fromDate <= schedule.from
      : schedule.dates.every((date) => date >= fromDate);
  if (takesAll) {
    return { ...d, lectures: lectures.map((l, i) => (i === at ? { ...l, ...patch } : l)) };
  }
  let before: Lecture;
  let after: Lecture;
  if (schedule.type === 'weekly') {
    before = { ...old, schedule: { ...schedule, until: addDays(fromDate, -1) } };
    after = { ...old, ...patch, id: newId, schedule: { ...schedule, from: fromDate } };
  } else {
    before = { ...old, schedule: { type: 'dates', dates: schedule.dates.filter((x) => x < fromDate) } };
    after = { ...old, ...patch, id: newId, schedule: { type: 'dates', dates: schedule.dates.filter((x) => x >= fromDate) } };
  }
  const next = [...lectures];
  next.splice(at, 1, before, after);
  const lectureChanges = (d.lectureChanges ?? []).map((c) =>
    c.lectureId === lectureId && c.date >= fromDate ? cleanChange({ ...c, lectureId: newId }, after) : c
  );
  return { ...d, lectures: next, lectureChanges: lectureChanges.filter((c) => Object.keys(c).length > 3) };
}

/** Drops the fields of a change that now equal its slot's values. */
function cleanChange(change: LectureChange, lecture: Lecture): LectureChange {
  const out = { ...change };
  if (out.start === lecture.start) delete out.start;
  if (out.end === lecture.end) delete out.end;
  if (out.room === lecture.room) delete out.room;
  return out;
}

/** Removes slots (and their changes) matching a predicate. */
export function removeLectures(d: AppData, drop: (l: Lecture) => boolean): AppData {
  if (!d.lectures) return d;
  const gone = new Set(d.lectures.filter(drop).map((l) => l.id));
  if (gone.size === 0) return d;
  return {
    ...d,
    lectures: d.lectures.filter((l) => !gone.has(l.id)),
    ...(d.lectureChanges && { lectureChanges: d.lectureChanges.filter((c) => !gone.has(c.lectureId)) }),
  };
}

/** A sensible new slot for a semester. */
export function newLecture(id: string, semester: Semester, kind: LectureKind, date = toLocalISO(new Date())): Lecture {
  const courseId = kind === 'event' ? '' : semester.courses[0]?.id ?? '';
  const base = { id, semesterId: semester.id, courseId, kind, room: '' };
  if (isSingleKind(kind)) {
    return { ...base, start: '09:00', end: kind === 'exam' ? '10:30' : '10:00', schedule: { type: 'dates', dates: [date] } };
  }
  const from = semester.start || date;
  return {
    ...base,
    start: '08:00',
    end: '09:30',
    // A weekend start date suggests Monday.
    schedule: { type: 'weekly', weekday: isoWeekday(from) > 5 ? 1 : isoWeekday(from), everyWeeks: 1, from },
  };
}

/**
 * Saves a single event (exam, event) from its popover: the slot itself holds
 * date, time and room; cancelled and the note stay a change on its date.
 * Adds the slot when it is new.
 */
export function saveSingleEvent(d: AppData, lecture: Lecture, extra: Pick<OccurrenceValues, 'cancelled' | 'note'>): AppData {
  const lectures = d.lectures ?? [];
  const exists = lectures.some((l) => l.id === lecture.id);
  let next: AppData = {
    ...d,
    lectures: exists ? lectures.map((l) => (l.id === lecture.id ? lecture : l)) : [...lectures, lecture],
    // The old date's change goes; the one below is keyed by the current date.
    ...(d.lectureChanges && { lectureChanges: d.lectureChanges.filter((c) => c.lectureId !== lecture.id) }),
  };
  const date = lecture.schedule.type === 'dates' ? lecture.schedule.dates[0] : undefined;
  if (date) {
    next = changeOccurrence(next, lecture.id, date, { date, start: lecture.start, end: lecture.end, room: lecture.room, ...extra });
  }
  return next;
}

/** One semester's timetable, as the views get it. */
export interface Timetable {
  semester: Semester | undefined;
  lectures: Lecture[];
  changes: LectureChange[];
}

export function occurrencesIn(t: Timetable, courseById: Map<string, Course>, from: string, to: string): Occurrence[] {
  return expandOccurrences(t.lectures, t.changes, t.semester, courseById, from, to);
}
