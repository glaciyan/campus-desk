import { t } from './i18n';

/** `backlog` is open but off the desk: a side tray left of To do. */
export type Status = 'backlog' | 'todo' | 'in_progress' | 'done' | 'old';

export type Course = {
  id: string;
  name: string;
  color: string;
  /** Moodle course id; the course page URL is derived from it (lib/links.ts). */
  moodleId?: string;
  /** Extra search aliases, separated by spaces or commas. */
  tags?: string;
};

export type Semester = {
  id: string;
  name: string;
  courses: Course[];
};

/** A checklist item inside a task. Open items come first, then done ones. */
export type Subtask = {
  id: string;
  title: string;
  done: boolean;
};

export type Task = {
  id: string;
  title: string;
  description: string;
  deadline: string; // '' if none, format yyyy-mm-dd
  status: Status;
  courseId: string;
  createdAt: number;
  /** Absent (never empty) when the task has no subtasks. */
  subtasks?: Subtask[];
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

/** Free-form Markdown; never shown on the board, calendar or agenda. */
export type Note = {
  id: string;
  /** Required; a note never changes semester. */
  semesterId: string;
  /** '' = a general note of its semester. */
  courseId: string;
  /** '' = untitled, labelled by its creation day (lib/notes.ts). */
  title: string;
  /** Markdown. */
  body: string;
  createdAt: number;
  updatedAt: number;
  /** Present only while the note is in the Trash. */
  trashedAt?: number;
  /** A relevant note: marked to look at again; purely visual. Absent when off. */
  relevant?: true;
};

export type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'courseId'>>;

export type NewLink = Omit<Link, 'id'>;
export type CoursePatch = Partial<Pick<Course, 'name' | 'color' | 'moodleId' | 'tags'>>;

export type AppData = {
  tasks: Task[];
  semesters: Semester[];
  /** Absent in vaults saved before the link manager existed. */
  links?: Link[];
  /** Absent in vaults saved before notes existed. */
  notes?: Note[];
  activeSemesterId: string;
};

export const STATUSES: Status[] = ['backlog', 'todo', 'in_progress', 'done', 'old'];

/** The column names in the current language (read at use, so a language switch shows at once). */
export const STATUS_LABELS: Record<Status, string> = {
  get backlog() {
    return t('status.backlog');
  },
  get todo() {
    return t('status.todo');
  },
  get in_progress() {
    return t('status.in_progress');
  },
  get done() {
    return t('status.done');
  },
  get old() {
    return t('status.old');
  },
};

export const statusColor = (status: Status) => `var(--status-${status})`;

export type View = 'kanban' | 'calendar' | 'notes' | 'mensa';
