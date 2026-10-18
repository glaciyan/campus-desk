import type { Status } from '../types';
import { parseDateText } from './dateParse';

/**
 * Import format: one task per line.
 *
 *     Title | course: CourseName | due: 2026-10-20 | status: todo | desc: Notes
 *
 * - Title: everything before the first `|` (required).
 * - `semester:` semester name, matched case-insensitively; created if
 *   missing. Defaults to the active semester.
 * - `course:` matched case-insensitively against the task's semester's
 *   courses; unknown courses are created automatically.
 * - `due:` `YYYY-MM-DD`, `today`, `tomorrow`, a weekday, `in 3 days`,
 *   `16 oct`, `24.10.` (see dateParse.ts).
 * - `status:` todo / doing / in-progress / done / backlog (default todo).
 * - `desc:` description (aliases: `description:`, `notes:`).
 * - `sub:` subtasks separated by `;`, done ones prefixed `[x]`.
 * - Blank lines and lines starting with `#` are ignored.
 */

export interface ParsedTask {
  title: string;
  semester: string; // raw semester name, '' = active semester
  description: string;
  deadline: string; // '' or yyyy-mm-dd
  status: Status;
  course: string; // raw course name, '' = use default course
  subtasks: { title: string; done: boolean }[];
}

export interface ParseError {
  line: number;
  reason: string;
}

export interface ParseResult {
  tasks: ParsedTask[];
  errors: ParseError[];
}

export const STATUS_ALIASES: Record<string, Status> = {
  backlog: 'backlog',
  later: 'backlog',
  someday: 'backlog',
  todo: 'todo',
  'to do': 'todo',
  open: 'todo',
  doing: 'in_progress',
  'in progress': 'in_progress',
  'in-progress': 'in_progress',
  in_progress: 'in_progress',
  wip: 'in_progress',
  active: 'in_progress',
  done: 'done',
  complete: 'done',
  completed: 'done',
  finished: 'done',
  old: 'old',
  archive: 'old',
  archived: 'old',
};

export function parseImport(text: string): ParseResult {
  const tasks: ParsedTask[] = [];
  const errors: ParseError[] = [];

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const lineNumber = index + 1;

    const parts = line.split('|').map((p) => p.trim());
    const title = parts[0];
    if (!title) {
      errors.push({ line: lineNumber, reason: 'missing title' });
      return;
    }

    let semester = '';
    let course = '';
    let deadline = '';
    let status: Status = 'todo';
    let description = '';
    const subtasks: ParsedTask['subtasks'] = [];
    let invalid = false;

    for (const part of parts.slice(1)) {
      const match = part.match(/^([a-zA-Z]+)\s*:\s*([\s\S]*)$/);
      if (!match) {
        errors.push({ line: lineNumber, reason: `unrecognized segment "${part}"` });
        invalid = true;
        break;
      }
      const key = match[1].toLowerCase();
      const value = match[2].trim();

      if (key === 'semester') {
        if (!value) {
          errors.push({ line: lineNumber, reason: 'empty semester name' });
          invalid = true;
          break;
        }
        semester = value;
      } else if (key === 'course') {
        if (!value) {
          errors.push({ line: lineNumber, reason: 'empty course name' });
          invalid = true;
          break;
        }
        course = value;
      } else if (key === 'due' || key === 'deadline') {
        const due = parseDateText(value);
        if (!due) {
          errors.push({ line: lineNumber, reason: `invalid date "${value}"` });
          invalid = true;
          break;
        }
        deadline = due;
      } else if (key === 'status') {
        const resolved = STATUS_ALIASES[value.toLowerCase()];
        if (!resolved) {
          errors.push({
            line: lineNumber,
            reason: `invalid status "${value}" (use todo / doing / done)`,
          });
          invalid = true;
          break;
        }
        status = resolved;
      } else if (key === 'desc' || key === 'description' || key === 'notes') {
        description = value;
      } else if (key === 'sub') {
        for (const item of value.split(';')) {
          const title = item.replace(/^\s*\[x\]/i, '').trim();
          if (title) subtasks.push({ title, done: title.length < item.trim().length });
        }
      } else {
        errors.push({
          line: lineNumber,
          reason: `unknown key "${key}" (use semester / course / due / status / desc / sub)`,
        });
        invalid = true;
        break;
      }
    }

    if (!invalid) tasks.push({ title, semester, description, deadline, status, course, subtasks: [...subtasks.filter((s) => !s.done), ...subtasks.filter((s) => s.done)] });
  });

  return { tasks, errors };
}
