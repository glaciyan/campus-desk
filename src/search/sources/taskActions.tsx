import type { CSSProperties } from 'react';
import { CardView } from '../../components/TaskCard';
import Icon from '../../components/Icons';
import { parseDateText, toLocalISO } from '../../lib/dateParse';
import { formatDeadline } from '../../lib/dates';
import { STATUS_LABELS, type Status, type Task } from '../../types';
import { scoreFields } from '../score';
import { dateGhosts, findChip } from '../chips';
import type { InlinePin, SearchContext, SearchItem, SearchSource } from '../types';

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

function row(ctx: SearchContext, task: Task, score: number, key: string, title: string, subtitle: string, run: () => void, chip?: string): SearchItem {
  const course = ctx.courseById.get(task.courseId);
  return {
    key,
    score,
    icon: <span className="finder__dot finder__dot--lg" style={{ background: `var(--status-${task.status})` }} />,
    title,
    subtitle,
    chip,
    meta: course && (
      <span className="card__course finder__course" style={{ '--course-color': course.color } as CSSProperties}>
        {course.name}
      </span>
    ),
    onSelect: run,
  };
}

const VERBS = [...Object.keys(STATUS_VERBS), ...MOVE_VERBS];

const LEADING_LINK_WORD = /^(?:to|until|on|by)\s*/i;

const taskPin = (ctx: SearchContext, task: Task): InlinePin => ({
  kind: 'task',
  id: task.id,
  title: task.title,
  color: ctx.courseById.get(task.courseId)?.color ?? 'var(--accent)',
});

/** A verb in `STATUS_VERBS` / `MOVE_VERBS` followed by (possibly empty) text. */
function parseCommand(query: string) {
  const m = /^(\w+)(?:\s+(.*))?$/.exec(query.trim());
  if (!m) return null;
  const verb = m[1].toLowerCase();
  if (!(verb in STATUS_VERBS) && !MOVE_VERBS.has(verb)) return null;
  return { verb, rest: m[2] ?? '' };
}

/**
 * The task argument has to be a chip: typed text only produces suggestions,
 * choosing one puts the chip in the text, and the action rows then act on
 * exactly that task.
 */
export const taskActionsSource: SearchSource = {
  id: 'task-actions',
  ghosts(ctx) {
    const m = /^(\w+)(?:\s+(.*))?$/.exec(ctx.query.trimStart());
    if (!m) return [];
    // After `move [task] to `: complete the date being typed (as a date chip).
    if (ctx.inlineTask) return MOVE_VERBS.has(m[1].toLowerCase()) ? dateGhosts(ctx.query) : [];
    // Still typing the verb: "mo" -> "move ".
    if (m[2] === undefined && !/\s$/.test(ctx.query)) return VERBS.map((v) => ({ text: `${v} `, rank: 2 }));
    // Verb typed: complete the task name (as a chip), keeping the verb as written.
    const verb = m[1].toLowerCase();
    if (!(verb in STATUS_VERBS) && !MOVE_VERBS.has(verb)) return [];
    const prefix = ctx.query.slice(0, ctx.query.length - (m[2] ?? '').length);
    return ctx.tasks.map((t) => ({ text: `${prefix}${t.title}`, inline: taskPin(ctx, t) }));
  },
  title: () => 'Update task',
  search(ctx) {
    const cmd = parseCommand(ctx.query);
    if (!cmd) return [];
    const { verb, rest } = cmd;
    const status = STATUS_VERBS[verb];

    // The chip is in place: act on exactly that task.
    const chip = ctx.inlineTask;
    const at = chip ? rest.indexOf(chip.title) : -1;
    if (chip && at >= 0) {
      if (status) return statusRows(ctx, [{ task: chip, score: 1 }], status);
      const after = rest.slice(at + chip.title.length).trim().replace(LEADING_LINK_WORD, '');
      const dateChipHere = findChip(ctx.chips, 'date');
      // A date chip is exact; typed text is parsed.
      const when = dateChipHere && after.includes(dateChipHere.title) ? dateChipHere.id : after;
      return moveRows(ctx, [{ task: chip, score: 1 }], when);
    }

    // No chip yet: suggest tasks; choosing one turns the text into a chip.
    if (!rest) return [];
    const name = rest.replace(/\s+(?:to|until|on|by)$/i, '').replace(/,\s*$/, '');
    const accept = status ? canSetStatus(status) : (t: Task) => t.status !== 'old';
    return pickRows(ctx, verb, matchTasks(ctx, name, accept));
  },
};

const canSetStatus = (status: Status) => (t: Task) =>
  status === 'todo' ? t.status === 'done' || t.status === 'old' : t.status !== status && t.status !== 'old' && t.status !== 'done';

function statusRows(ctx: SearchContext, matches: { task: Task; score: number }[], status: Status): SearchItem[] {
  return matches
    .filter(({ task }) => canSetStatus(status)(task))
    .map(({ task, score }) =>
      row(
        ctx,
        task,
        score,
        `${status}-${task.id}`,
        `Mark “${task.title}” ${status === 'todo' ? 'as to do' : STATUS_LABELS[status].toLowerCase()}`,
        `${STATUS_LABELS[task.status]} → ${STATUS_LABELS[status]}${task.deadline ? ` · due ${formatDeadline(task.deadline)}` : ''}`,
        () => ctx.actions.updateTask(task.id, { status }),
        status === 'todo' ? 'reopen' : STATUS_LABELS[status].toLowerCase()
      )
    );
}

/** Matching tasks as cards; choosing one makes it a chip in the query. */
function pickRows(ctx: SearchContext, verb: string, matches: { task: Task; score: number }[]): SearchItem[] {
  const move = MOVE_VERBS.has(verb);
  return matches.map(({ task, score }) => ({
    key: `pick-${task.id}`,
    score,
    icon: <Icon name="corner-down-left" size={15} />,
    title: `${verb} “${task.title}”`,
    preview: pickCard(ctx, verb, task),
    complete: `${verb} ${task.title} ${move ? 'to ' : ''}`,
    inline: taskPin(ctx, task),
    chip: 'choose',
    onSelect: () => {},
  }));
}

function pickCard(ctx: SearchContext, verb: string, task: Task) {
  const hint = MOVE_VERBS.has(verb) ? 'then type a date (friday, 16 oct, by 2 days)' : 'choose this task';
  return (
    <span className="finder__preview">
      <span className="finder__preview-label">
        {STATUS_LABELS[task.status]} · {verb[0].toUpperCase() + verb.slice(1)}: {hint}
      </span>
      <CardView task={task} course={ctx.courseById.get(task.courseId)} />
    </span>
  );
}

/** The final "move to <date>" rows; with the chip set and no valid date yet, the pending card. */
function moveRows(ctx: SearchContext, matches: { task: Task; score: number }[], when: string): SearchItem[] {
  const days = parseDuration(when);
  const fixed = days === null ? parseDateText(when) : null;
  if (days === null && !fixed) {
    return matches.map(({ task, score }) => ({
      key: `pending-${task.id}`,
      score,
      icon: <Icon name="corner-down-left" size={15} />,
      title: `Move “${task.title}”`,
      preview: pickCard(ctx, 'move', task),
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
      () => ctx.actions.updateTask(task.id, { deadline }),
      `to ${formatDeadline(deadline)}`
    );
  });
}
