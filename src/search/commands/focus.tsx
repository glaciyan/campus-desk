import Icon from '../../components/Icons';
import { clockTime, formatDuration, parseDurationMs } from '../../lib/duration';
import { STATUS_LABELS, type Task } from '../../types';
import type { Command, Param } from '../types';
import { courseTag, statusDot, taskPreview } from './shared';
import { runSlots } from './slots';

/**
 * `[focus] [task] ⇥ [duration]` (also pomodoro)
 *
 * A focus session on one task in the island: a countdown in the course's
 * colour with the task under the clock and a button to mark it done. The
 * length is optional (25 min). A To do task moves to Doing when it starts.
 */

const PARAMS: Param[] = [
  { name: 'task', kind: 'task', placeholder: 'task' },
  { name: 'duration', kind: 'duration', placeholder: 'duration', optional: true },
];

const DEFAULT_MS = 25 * 60_000;

const focusable = (t: Task) => t.status !== 'done' && t.status !== 'old';

export const focusCommand: Command = {
  id: 'focus',
  aliases: ['focus', 'pomodoro'],
  title: 'Focus on a task',
  usage: 'task ⇥ duration',
  icon: 'timer',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: 'Focus',
      accept: focusable,
      dedupeTop: true,
      preview(get, problem) {
        const task = ctx.tasks.find((t) => t.id === get('task')?.id);
        const picked = get('duration');
        const ms = picked ? parseDurationMs(picked.label) : DEFAULT_MS;
        if (!task || ms === null) {
          return problem ? { key: 'none', score: 0, icon: <Icon name="timer" size={15} />, title: `${problem[0].toUpperCase()}${problem.slice(1)}` } : null;
        }
        const moves = task.status === 'todo';
        const label = `Focus ${formatDuration(ms)} · ends ${clockTime(Date.now() + ms)}${moves ? ` · ${STATUS_LABELS.todo} → ${STATUS_LABELS.in_progress}` : ''}`;
        return {
          key: task.id,
          score: 1,
          icon: <Icon name="timer" size={15} />,
          title: `Focus on “${task.title}” for ${formatDuration(ms)}`,
          preview: taskPreview(ctx, task, label, moves ? { status: 'in_progress' } : undefined),
          chip: 'focus',
          onSelect: () => ctx.actions.startFocus(task.id, ms),
        };
      },
      suggestion(c, param) {
        if (param.kind === 'duration') {
          const ms = parseDurationMs(c.pill.label) ?? 0;
          return { icon: <Icon name="timer" size={15} />, title: c.pill.label, subtitle: `ends ${clockTime(Date.now() + ms)}` };
        }
        const task = ctx.tasks.find((t) => t.id === c.pill.id)!;
        return { icon: statusDot(task), title: task.title, subtitle: STATUS_LABELS[task.status], meta: courseTag(ctx, task) };
      },
      suggestionTitle: (param, others) => (param.kind === 'duration' ? 'Duration' : others ? 'Other matches' : 'Choose a task'),
    }),
};
