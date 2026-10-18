import type { Semester } from '../types';

/**
 * Instructions for an AI agent that turns arbitrary text into lines for the
 * task import (see importParse.ts). Keep in sync with the import format.
 */
export function buildImportPrompt(semesters: Semester[], activeSemesterId: string, today = new Date()): string {
  const active = semesters.find((s) => s.id === activeSemesterId);
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((n, i) => String(n).padStart(i ? 2 : 4, '0'))
    .join('-');
  const weekday = today.toLocaleDateString('en-US', { weekday: 'long' });
  const courses = active?.courses ?? [];
  const courseList = courses.length
    ? courses.map((c) => `- ${c.name}${c.tags?.trim() ? ` (also known as: ${c.tags.trim().split(/[\s,]+/).join(', ')})` : ''}`).join('\n')
    : '- (none yet)';

  return `You convert text into tasks for my university todo app. I will paste arbitrary text (emails, lecture notes, syllabi, chat messages, ...). Find every task, assignment, exam or deadline in it and answer with import lines only.

Today is ${weekday}, ${date}.
Current semester: ${active?.name ?? '(none)'}

Courses in the current semester:
${courseList}

Output format: one task per line, fields separated by "|", in a single code block, with no other commentary:

Title | course: Course name | due: YYYY-MM-DD | status: todo | desc: Notes

Rules:
- Title is required and comes first. Keep it short and actionable (e.g. "Problem set 4").
- course: use one of the course names above exactly. If a task clearly belongs to none of them, omit the field (do not invent a course unless the text clearly names a new one).
- due: always write an absolute date as YYYY-MM-DD. Resolve relative dates ("next Friday", "in two weeks") from today's date above. Omit the field if the text gives no deadline.
- status: todo (default, omit it), doing, done or old. Only set it if the text says so.
- desc: optional short notes such as room, link or requirements. Inline markdown is allowed: **bold**, *italic*, \`code\`, [label](https://url).
- sub: optional subtasks (steps of one task) separated by ";", done ones prefixed with [x], e.g. sub: Exercise 1; Exercise 2. Only use it when the text lists steps of one task.
- Omit semester: the current semester is the default.
- Never use the "|" character inside a value, and keep every task on a single line (no line breaks).
- Lines starting with # are ignored; do not output anything else.
- Do not create duplicates, and skip text that is not a task.

Here is the text:
`;
}
