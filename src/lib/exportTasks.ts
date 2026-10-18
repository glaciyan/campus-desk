import type { AppData, Course, Semester, Status } from '../types';

/**
 * Serializes all tasks into the import format so exports round-trip through
 * the Import dialog. Lossy by design: newlines become spaces and `|` becomes
 * `¦` (the import format is line and pipe based), `;` in subtask titles
 * becomes `,`; course colors and task order/ids are not preserved.
 */

const STATUS_TOKEN: Record<Status, string> = {
  backlog: 'backlog',
  todo: 'todo',
  in_progress: 'doing',
  done: 'done',
  old: 'old',
};

function clean(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '¦').trim();
}

export function exportTasks(data: AppData): string {
  const courses = new Map<string, Course>();
  const semesterByCourse = new Map<string, Semester>();
  for (const semester of data.semesters) {
    for (const course of semester.courses) {
      courses.set(course.id, course);
      semesterByCourse.set(course.id, semester);
    }
  }

  const lines: string[] = [];
  for (const task of data.tasks) {
    const course = courses.get(task.courseId);
    const semester = course ? semesterByCourse.get(task.courseId) : undefined;
    const segments = [clean(task.title)];
    if (semester) segments.push(`semester: ${clean(semester.name)}`);
    if (course) segments.push(`course: ${clean(course.name)}`);
    if (task.deadline) segments.push(`due: ${task.deadline}`);
    if (task.status !== 'todo') segments.push(`status: ${STATUS_TOKEN[task.status]}`);
    if (task.description) segments.push(`desc: ${clean(task.description)}`);
    if (task.subtasks?.length) {
      const items = task.subtasks.map((s) => `${s.done ? '[x] ' : ''}${clean(s.title).replace(/;/g, ',')}`);
      segments.push(`sub: ${items.join('; ')}`);
    }
    lines.push(segments.join(' | '));
  }
  return lines.join('\n');
}

/** Saves every task (across all semesters) as an import-compatible text file. */
export function downloadTasks(data: AppData) {
  const blob = new Blob([exportTasks(data)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `campus-desk-${new Date().toISOString().slice(0, 10)}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}
