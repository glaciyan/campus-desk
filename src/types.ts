export type Status = 'todo' | 'in_progress' | 'done' | 'old';

export type Course = {
  id: string;
  name: string;
  color: string;
  /** Moodle course id; the course page URL is derived from it (lib/links.ts). */
  moodleId?: string;
  /** Extra search aliases, separated by spaces or commas. */
  tags?: string;
};

/** A break in the lecture period (yyyy-mm-dd, inclusive): it hides every session on its days. */
export type Holiday = { id: string; name: string; start: string; end: string };

export type Semester = {
  id: string;
  name: string;
  courses: Course[];
  /** First day of the lecture period (yyyy-mm-dd). */
  start?: string;
  /** Last day of the lecture period; weekly sessions end here unless they say otherwise. */
  end?: string;
  holidays?: Holiday[];
};

export type Task = {
  id: string;
  title: string;
  description: string;
  deadline: string; // '' if none, format yyyy-mm-dd
  status: Status;
  courseId: string;
  createdAt: number;
};

/**
 * A quick-launch URL for the search bar. `semesterId === ''` makes it a global
 * link (e.g. the canteen); otherwise it belongs to one semester and may point
 * at one of its courses. Moodle courses are not links: they are a `moodleId`
 * on the course itself.
 */
export type Link = {
  id: string;
  title: string;
  url: string;
  semesterId: string;
  courseId: string;
  /** Extra search aliases, separated by spaces or commas. */
  tags: string;
};

export type LectureKind = 'lecture' | 'lab' | 'exam' | 'event';

export type LectureSchedule =
  | {
      type: 'weekly';
      /** Monday = 1 … Sunday = 7. */
      weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
      /** 2 = biweekly; the A/B weeks count from `from`. */
      everyWeeks: 1 | 2;
      /** First day it may happen (not every course starts with the semester). */
      from: string;
      /** Last day; default: the semester's `end`. */
      until?: string;
    }
  /** A single date (an exam) or an irregular list (labs). */
  | { type: 'dates'; dates: string[] };

/**
 * A timetable slot: a lecture, a lab, an exam or another event. Its
 * occurrences are computed (lib/timetable.ts), never stored.
 */
export type Lecture = {
  id: string;
  /** The semester whose timetable it is in (an event may have no course). */
  semesterId: string;
  /** Required for lectures, labs and exams; '' only for a plain event. */
  courseId: string;
  kind: LectureKind;
  /** 'HH:MM' */
  start: string;
  end: string;
  room: string;
  /** Optional name; events without a course show it instead of the course. */
  title?: string;
  schedule: LectureSchedule;
};

/** A change to one occurrence, identified by its lecture and ORIGINAL date (so it survives a move). */
export type LectureChange = {
  id: string;
  lectureId: string;
  date: string;
  cancelled?: boolean;
  start?: string;
  end?: string;
  /** New date. */
  moveTo?: string;
  room?: string;
  note?: string;
};

export type AppData = {
  tasks: Task[];
  semesters: Semester[];
  /** Absent in vaults saved before the link manager existed. */
  links?: Link[];
  /** Timetable slots; absent in vaults saved before the timetable existed. */
  lectures?: Lecture[];
  lectureChanges?: LectureChange[];
  activeSemesterId: string;
};

export const STATUSES: Status[] = ['todo', 'in_progress', 'done', 'old'];

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'To do',
  in_progress: 'Doing Today',
  done: 'Done',
  old: 'Old',
};

export const STATUS_COLORS: Record<Status, string> = {
  todo: '#9a9aa5',
  in_progress: '#d97706',
  done: '#067647',
  old: '#8b8b98',
};

export type View = 'kanban' | 'calendar' | 'mensa';
