import type { AppData, Course, CoursePatch, NewLink, Note, NotePatch, Semester, Status, Task } from '../types';
import { nextCourseColor, uid } from '../seed';
import { bestCourse } from '../search/score';
import type { ParsedTask } from './importParse';
import { createTask } from './tasks';
import { newSubtask } from './subtasks';
import { byDeadline } from './sort';

/**
 * Pure `AppData -> AppData` steps. Workspace is the only caller: it applies them
 * through `update()`, so every mutation of the app's data stays in one place.
 */

/** Import maps `course: db` onto an existing course from word starts and initials, not looser guesses. */
const FUZZY_COURSE_MIN_SCORE = 65;

/** The active semester, or the first one. */
export const activeSemesterOf = (d: AppData) => d.semesters.find((s) => s.id === d.activeSemesterId) ?? d.semesters[0];

/** Whether the task belongs to the semester: no course, or one of its courses. */
export const inSemester = (semester: Semester | undefined, t: Task) =>
  t.courseId === '' || !!semester?.courses.some((c) => c.id === t.courseId);

// ---------- tasks ----------

/** A new task joins the bottom of its column, like dropping it there (moveTask). */
export function appendTask(d: AppData, task: Task): AppData {
  let at = d.tasks.length;
  for (let i = 0; i < d.tasks.length; i++) if (d.tasks[i].status === task.status) at = i + 1;
  const tasks = [...d.tasks];
  tasks.splice(at, 0, task);
  return { ...d, tasks };
}

/** The task replaced by its new version, or appended when it is new. */
export const saveTask = (d: AppData, task: Task): AppData =>
  d.tasks.some((t) => t.id === task.id) ? { ...d, tasks: d.tasks.map((t) => (t.id === task.id ? task : t)) } : appendTask(d, task);

/** `patch` applied to every task in `ids`. */
export const patchTasks = (d: AppData, ids: ReadonlySet<string>, patch: Partial<Task>): AppData => ({
  ...d,
  tasks: d.tasks.map((t) => (ids.has(t.id) ? { ...t, ...patch } : t)),
});

export const removeTasks = (d: AppData, ids: ReadonlySet<string>): AppData => ({ ...d, tasks: d.tasks.filter((t) => !ids.has(t.id)) });

/** The task into column `target`: before/after `overTaskId`, else the bottom of the column. */
export function moveTask(d: AppData, taskId: string, target: Status, overTaskId?: string, insertAfter = false): AppData {
  const tasks = [...d.tasks];
  const from = tasks.findIndex((t) => t.id === taskId);
  if (from < 0) return d;
  const [moved] = tasks.splice(from, 1);
  let at = tasks.length;
  if (overTaskId) {
    const i = tasks.findIndex((t) => t.id === overTaskId);
    if (i >= 0) at = insertAfter ? i + 1 : i;
  } else {
    for (let i = 0; i < tasks.length; i++) {
      if (tasks[i].status === target) at = i + 1;
    }
  }
  tasks.splice(at, 0, { ...moved, status: target });
  return { ...d, tasks };
}

/** `taskId` takes the place of `overTaskId` (a reorder inside one column). */
export function reorderTask(d: AppData, taskId: string, overTaskId: string): AppData {
  const from = d.tasks.findIndex((t) => t.id === taskId);
  const to = d.tasks.findIndex((t) => t.id === overTaskId);
  if (from < 0 || to < 0) return d;
  const tasks = [...d.tasks];
  const [moved] = tasks.splice(from, 1);
  tasks.splice(to, 0, moved);
  return { ...d, tasks };
}

/**
 * Sorts one column by deadline (soonest first, none last) in place: the sorted tasks go back
 * into the same array slots, so other columns and the global order around them stay untouched.
 */
export function sortColumnByDeadline(d: AppData, status: Status): AppData {
  const at = d.tasks.map((t, i) => (t.status === status ? i : -1)).filter((i) => i >= 0);
  const sorted = at.map((i) => d.tasks[i]).sort(byDeadline);
  if (at.length === 0 || at.every((pos, k) => d.tasks[pos] === sorted[k])) return d;
  const tasks = [...d.tasks];
  at.forEach((pos, k) => {
    tasks[pos] = sorted[k];
  });
  return { ...d, tasks };
}

/** Appends imported tasks, creating the semesters and courses they name. */
export function importTasks(d: AppData, tasks: ParsedTask[]): AppData {
  const semesters: Semester[] = d.semesters.map((s) => ({ ...s, courses: [...s.courses] }));
  const ensureSemester = (name: string): Semester => {
    const found = semesters.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (found) return found;
    const created: Semester = { id: uid('sem'), name, courses: [] };
    semesters.push(created);
    return created;
  };
  const active = semesters.find((s) => s.id === d.activeSemesterId) ?? semesters[0];
  const ensureCourse = (semester: Semester, name: string): Course => {
    const found =
      semester.courses.find((c) => c.name.toLowerCase() === name.toLowerCase()) ??
      bestCourse(semester.courses, name, FUZZY_COURSE_MIN_SCORE);
    if (found) return found;
    const created: Course = { id: uid('c'), name, color: nextCourseColor(semester.courses) };
    semester.courses.push(created);
    return created;
  };
  const created = Date.now();
  const newTasks = tasks.map((t, i) => {
    const semester = t.semester ? ensureSemester(t.semester) : active;
    const courseId = t.course ? ensureCourse(semester, t.course).id : '';
    return createTask({
      title: t.title,
      description: t.description,
      deadline: t.deadline,
      status: t.status,
      courseId,
      createdAt: created + i,
      ...(t.subtasks.length > 0 && { subtasks: t.subtasks.map((st) => newSubtask(st.title, st.done)) }),
    });
  });
  return { ...d, tasks: [...d.tasks, ...newTasks], semesters };
}

// ---------- links ----------

export const addLink = (d: AppData, link: NewLink): AppData => ({ ...d, links: [...(d.links ?? []), { ...link, id: uid('l') }] });

export const updateLink = (d: AppData, id: string, patch: Partial<NewLink>): AppData => ({
  ...d,
  links: (d.links ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
});

export const removeLink = (d: AppData, id: string): AppData => ({ ...d, links: (d.links ?? []).filter((l) => l.id !== id) });

// ---------- notes ----------

export const addNote = (d: AppData, note: Note): AppData => ({ ...d, notes: [...(d.notes ?? []), note] });

const mapNote = (d: AppData, id: string, fn: (n: Note) => Note): AppData => ({
  ...d,
  notes: (d.notes ?? []).map((n) => (n.id === id ? fn(n) : n)),
});

export const patchNote = (d: AppData, id: string, patch: NotePatch): AppData =>
  mapNote(d, id, (n) => {
    const next = { ...n, ...patch };
    // Writing back the same text is not an edit: `updatedAt` stays.
    return next.title === n.title && next.body === n.body && next.courseId === n.courseId ? n : { ...next, updatedAt: Date.now() };
  });

/** Into the Trash (not an edit: `updatedAt` stays). */
export const trashNote = (d: AppData, id: string): AppData => mapNote(d, id, (n) => ({ ...n, trashedAt: Date.now() }));

export const restoreNote = (d: AppData, id: string): AppData =>
  mapNote(d, id, ({ trashedAt: _, ...n }) => n);

/** Marks or unmarks a relevant note (not an edit: `updatedAt` stays). */
export const setNoteRelevant = (d: AppData, id: string, on: boolean): AppData =>
  mapNote(d, id, ({ relevant: _, ...n }) => (on ? { ...n, relevant: true } : n));

/** For good: deletes permanently, empties the Trash, discards an empty note. */
export const removeNotes = (d: AppData, ids: Set<string>): AppData => ({ ...d, notes: (d.notes ?? []).filter((n) => !ids.has(n.id)) });

// ---------- semesters and courses ----------

export const activateSemester = (d: AppData, id: string): AppData => ({ ...d, activeSemesterId: id });

export const addSemester = (d: AppData, name: string): AppData => ({
  ...d,
  semesters: [...d.semesters, { id: uid('sem'), name, courses: [] }],
});

export const renameSemester = (d: AppData, id: string, name: string): AppData => ({
  ...d,
  semesters: d.semesters.map((s) => (s.id === id ? { ...s, name } : s)),
});

/** The semester with its courses, their tasks, its links and its notes. */
export const removeSemester = (d: AppData, id: string): AppData => {
  const courseIds = new Set(d.semesters.find((s) => s.id === id)?.courses.map((c) => c.id));
  return {
    ...d,
    tasks: d.tasks.filter((t) => !courseIds.has(t.courseId)),
    semesters: d.semesters.filter((s) => s.id !== id),
    ...(d.links && { links: d.links.filter((l) => l.semesterId !== id) }),
    ...(d.notes && { notes: d.notes.filter((n) => n.semesterId !== id) }),
  };
};

const mapSemester = (d: AppData, id: string, fn: (s: Semester) => Semester): AppData => ({
  ...d,
  semesters: d.semesters.map((s) => (s.id === id ? fn(s) : s)),
});

export const addCourse = (d: AppData, semesterId: string, name: string, moodleId: string): AppData =>
  mapSemester(d, semesterId, (s) => ({
    ...s,
    courses: [...s.courses, { id: uid('c'), name, color: nextCourseColor(s.courses), ...(moodleId && { moodleId }) }],
  }));

export const updateCourse = (d: AppData, semesterId: string, courseId: string, patch: CoursePatch): AppData =>
  mapSemester(d, semesterId, (s) => ({ ...s, courses: s.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)) }));

/** The course and its tasks; its links and notes survive, they just lose the association. */
export const removeCourse = (d: AppData, semesterId: string, courseId: string): AppData => ({
  ...mapSemester(d, semesterId, (s) => ({ ...s, courses: s.courses.filter((c) => c.id !== courseId) })),
  tasks: d.tasks.filter((t) => t.courseId !== courseId),
  ...(d.links && { links: d.links.map((l) => (l.courseId === courseId ? { ...l, courseId: '' } : l)) }),
  ...(d.notes && { notes: d.notes.map((n) => (n.courseId === courseId ? { ...n, courseId: '' } : n)) }),
});
