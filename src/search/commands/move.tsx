import Icon from '../../components/Icons';
import { toLocalISO } from '../../lib/dateParse';
import { formatDeadline } from '../../lib/dates';
import type { Task } from '../../types';
import { parseDuration } from '../args';
import type { Command, Param } from '../types';
import { courseTag, statusDot, taskPreview } from './shared';
import { runSlots } from './slots';

/**
 * `[move] [task] ⇥ [date]` (also postpone, reschedule)
 *
 * The date slot takes a date (`friday`, `16 oct`, `tomo`) or a duration
 * relative to the current deadline (`by 2 days`, `1 week`). Typed text
 * resolves to its best match, shown in the preview row; Enter moves exactly
 * that.
 */

const PARAMS: Param[] = [
  { name: 'task', kind: 'task', placeholder: 'task' },
  { name: 'when', kind: 'when', placeholder: 'date' },
];

function shiftDate(from: string, days: number): string {
  const d = from ? new Date(`${from}T00:00:00`) : new Date();
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

const movable = (t: Task) => t.status !== 'old' && t.status !== 'done';

export const moveCommand: Command = {
  id: 'move',
  aliases: ['move', 'postpone', 'reschedule'],
  title: 'Move a deadline',
  usage: 'task ⇥ date',
  icon: 'arrow-right',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: 'Move',
      accept: movable,
      dedupeTop: true,
      preview(get, problem) {
        const task = ctx.tasks.find((t) => t.id === get('task')?.id);
        const when = get('when');
        if (!task || !when) {
          return problem
            ? { key: 'none', score: 0, icon: <Icon name="arrow-right" size={15} />, title: `${problem[0].toUpperCase()}${problem.slice(1)}` }
            : null;
        }
        // A date pill is the new deadline; a text pill is a duration from the current one.
        const deadline = when.kind === 'date' ? when.id : shiftDate(task.deadline, parseDuration(when.label) ?? 0);
        const from = task.deadline ? `due ${formatDeadline(task.deadline)}` : 'no deadline';
        return {
          key: `move-${task.id}`,
          score: 1,
          icon: statusDot(task),
          title: `Move “${task.title}” to ${formatDeadline(deadline)}`,
          preview: taskPreview(ctx, task, `${from} → due ${formatDeadline(deadline)}`, { deadline }),
          chip: `to ${formatDeadline(deadline)}`,
          onSelect: () => ctx.actions.updateTask(task.id, { deadline }),
        };
      },
      suggestion(c, param) {
        if (param.kind === 'task') {
          const task = ctx.tasks.find((t) => t.id === c.pill.id)!;
          const due = task.deadline ? `due ${formatDeadline(task.deadline)}` : 'no deadline';
          return { icon: statusDot(task), title: task.title, subtitle: due, meta: courseTag(ctx, task) };
        }
        return {
          icon: <Icon name="calendar" size={15} />,
          title: c.pill.label,
          subtitle: c.pill.kind === 'date' ? 'new deadline' : 'from the current deadline',
        };
      },
      suggestionTitle: (param, others) => (param.kind === 'task' ? (others ? 'Other matches' : 'Choose a task') : 'Date'),
    }),
};
