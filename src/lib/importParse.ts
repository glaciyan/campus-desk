import type { Status } from '../types';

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
 * - `due:` `YYYY-MM-DD`, `today`, or `tomorrow`.
 * - `status:` todo / doing / in-progress / done (default todo).
 * - `desc:` description (aliases: `description:`, `notes:`).
 * - Blank lines and lines starting with `#` are ignored.
 */

export interface ParsedTask {
  title: string;
  semester: string; // raw semester name, '' = active semester
  description: string;
  deadline: string; // '' or yyyy-mm-dd
  status: Status;
  course: string; // raw course name, '' = use default course
}

export interface ParseError {
  line: number;
  reason: string;
}

export interface ParseResult {
  tasks: ParsedTask[];
  errors: ParseError[];
}

function toLocalISO(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDue(value: string): string | null {
  const lower = value.toLowerCase();
  if (lower === 'today' || lower === 'tomorrow') {
    const d = new Date();
    if (lower === 'tomorrow') d.setDate(d.getDate() + 1);
    return toLocalISO(d);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = new Date(`${value}T00:00:00`);
    if (!Number.isNaN(d.getTime()) && toLocalISO(d) === value) return value;
  }
  return null;
}

const STATUS_ALIASES: Record<string, Status> = {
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
        const due = parseDue(value);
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
      } else {
        errors.push({
          line: lineNumber,
          reason: `unknown key "${key}" (use semester / course / due / status / desc)`,
        });
        invalid = true;
        break;
      }
    }

    if (!invalid) tasks.push({ title, semester, description, deadline, status, course });
  });

  return { tasks, errors };
}
