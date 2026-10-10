import type { CSSProperties } from 'react';
import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { parseDateText, toLocalISO } from '../../lib/dateParse';
import { formatDeadline } from '../../lib/dates';
import { STATUS_LABELS, type Status, type Task } from '../../types';
import { scoreFields } from '../score';
import type { SearchContext, SearchItem, SearchSource } from '../types';

/**
 * Verbs that change an existing task, matched fuzzily by title/course:
 *
 *     done <task>  ·  doing <task>  ·  reopen <task>
 *     move <task> to <date>  ·  move <task>, <date>   (also: reschedule, postpone)
 *     postpone <task> by 2 days                        (relative to its deadline)
 *
 * Dates use the shared parser (`friday`, `16 oct`, `in 3 days`, …).
 */

const STATUS_VERBS: Record<string, Status> = {
  done: 'done',
  finish: 'done',
  complete: 'done',
  doing: 'in_progress',
  start: 'in_progress',
  reopen: 'todo',
};

const MOVE_VERBS = new Set(['move', 'reschedule', 'postpone']);

const LIMIT = 5;

/** Splits `<task> to <date>` / `<task>, <date>` at the last separator. */
function splitMove(rest: string): [string, string] | null {
  const comma = rest.lastIndexOf(',');
  if (comma >= 0) return [rest.slice(0, comma), rest.slice(comma + 1)];
  const words = /\s(?:to|until|on|by)\s/g;
  let last: RegExpExecArray | null = null;
  for (let m = words.exec(rest); m; m = words.exec(rest)) last = m;
  return last ? [rest.slice(0, last.index), rest.slice(last.index + last[0].length)] : null;
}

/** "2 days", "1 week", "3d" -> number of days. */
function parseDuration(text: string): number | null {
  const m = /^(\d+)\s*(d|days?|w|weeks?)$/i.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * (m[2][0].toLowerCase() === 'w' ? 7 : 1);
}

function shiftDate(from: string, days: number): string {
  const d = from ? new Date(`${from}T00:00:00`) : new Date();
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

function matchTasks(ctx: SearchContext, text: string, accept: (t: Task) => boolean) {
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  return ctx.tasks
    .filter(accept)
    .flatMap((task) => {
      const score = scoreFields(tokens, [
        { text: task.title, weight: 3 },
        { text: ctx.courseById.get(task.courseId)?.name ?? '', weight: 2 },
      ]);
      return score === null ? [] : { task, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, LIMIT);
}

function row(ctx: SearchContext, task: Task, score: number, key: string, title: string, subtitle: string, run: () => void): SearchItem {
  const course = ctx.courseById.get(task.courseId);
  return {
    key,
    score,
    icon: <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />,
    title,
    subtitle,
    meta: course && (
      <span className="card__course finder__course" style={{ '--course-color': course.color } as CSSProperties}>
        {course.name}
      </span>
    ),
    onSelect: run,
  };
}

const VERBS = [...Object.keys(STATUS_VERBS), ...MOVE_VERBS];

export const taskActionsSource: SearchSource = {
  id: 'task-actions',
  ghosts(ctx) {
    const m = /^(\w+)(?:\s+(.*))?$/.exec(ctx.query.trimStart());
    if (!m || ctx.pinnedTaskId) return [];
    // Still typing the verb: "mo" -> "move ".
    if (m[2] === undefined && !/\s$/.test(ctx.query)) return VERBS.map((v) => ({ text: `${v} `, rank: 2 }));
    // Verb typed: complete the task name, keeping the verb as written.
    const verb = m[1].toLowerCase();
    if (!(verb in STATUS_VERBS) && !MOVE_VERBS.has(verb)) return [];
    const prefix = ctx.query.slice(0, ctx.query.length - (m[2] ?? '').length);
    return ctx.tasks.map((t) => ({ text: `${prefix}${t.title}` }));
  },
  title: () => 'Update task',
  search(ctx) {
    const m = /^(\w+)(?:\s+(.*))?$/.exec(ctx.query.trim());
    if (!m) return [];
    const verb = m[1].toLowerCase();
    const rest = m[2] ?? '';

    // A task is pinned: the rest of the query is only the date part.
    if (ctx.pinnedTaskId) {
      const task = ctx.tasks.find((t) => t.id === ctx.pinnedTaskId);
      if (!task || !MOVE_VERBS.has(verb)) return [];
      const when = rest.replace(/^(?:to|until|on|by)\s*/i, '');
      return moveRows(ctx, [{ task, score: 1 }], when);
    }
    if (!rest) return [];

    const status = STATUS_VERBS[verb];
    if (status) {
      const open = (t: Task) => (status === 'todo' ? t.status === 'done' || t.status === 'old' : t.status !== status && t.status !== 'old' && t.status !== 'done');
      return matchTasks(ctx, rest, open).map(({ task, score }) =>
        row(
          ctx,
          task,
          score,
          `${status}-${task.id}`,
          `Mark “${task.title}” ${status === 'todo' ? 'as to do' : STATUS_LABELS[status].toLowerCase()}`,
          `${STATUS_LABELS[task.status]} → ${STATUS_LABELS[status]}${task.deadline ? ` · due ${formatDeadline(task.deadline)}` : ''}`,
          () => ctx.actions.updateTask(task.id, { status })
        )
      );
    }

    if (MOVE_VERBS.has(verb)) {
      const parts = splitMove(rest);
      const hasDate = parts !== null && (parseDuration(parts[1]) !== null || parseDateText(parts[1]) !== null);
      const name = (parts?.[0] ?? rest).replace(/\s+(?:to|until|on|by)$/i, '').replace(/,\s*$/, '');
      const matches = matchTasks(ctx, name, (t) => t.status !== 'old');
      return hasDate ? moveRows(ctx, matches, parts[1]) : pickRows(ctx, verb, matches);
    }
    return [];
  },
};

/** Suggestions while no date is typed: choosing one pins that exact task. */
function pickRows(ctx: SearchContext, verb: string, matches: { task: Task; score: number }[]): SearchItem[] {
  return matches.map(({ task, score }) => ({
    key: `pick-${task.id}`,
    score,
    icon: <Icon name="corner-down-left" size={15} />,
    title: `${verb} “${task.title}”`,
    preview: pendingCard(ctx, verb, task),
    complete: `${verb} to `,
    pinTask: { id: task.id, title: task.title },
    onSelect: () => {},
  }));
}

function pendingCard(ctx: SearchContext, verb: string, task: Task) {
  return (
    <span className="finder__preview">
      <span className="finder__preview-label">
        {STATUS_LABELS[task.status]} · {verb[0].toUpperCase() + verb.slice(1)} to… type a date (friday, 16 oct, by 2 days)
      </span>
      <CardView task={task} course={ctx.courseById.get(task.courseId)} />
    </span>
  );
}

/** The final "move to <date>" rows; with a pinned task and no valid date yet, the pending card. */
function moveRows(ctx: SearchContext, matches: { task: Task; score: number }[], when: string): SearchItem[] {
  const days = parseDuration(when);
  const fixed = days === null ? parseDateText(when) : null;
  if (days === null && !fixed) {
    return matches.map(({ task, score }) => ({
      key: `pending-${task.id}`,
      score,
      icon: <Icon name="corner-down-left" size={15} />,
      title: `Move “${task.title}”`,
      preview: pendingCard(ctx, 'move', task),
      complete: ctx.query,
      onSelect: () => {},
    }));
  }
  return matches.map(({ task, score }) => {
    const deadline = fixed ?? shiftDate(task.deadline, days ?? 0);
    return row(
      ctx,
      task,
      score,
      `move-${task.id}`,
      `Move “${task.title}” to ${formatDeadline(deadline)}`,
      `${task.deadline ? `due ${formatDeadline(task.deadline)}` : 'no deadline'} → due ${formatDeadline(deadline)}`,
      () => ctx.actions.updateTask(task.id, { deadline })
    );
  });
}
