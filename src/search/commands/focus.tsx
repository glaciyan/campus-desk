import Icon from '../../components/Icons';
import { clockTime, formatDuration, parseDurationMs } from '../../lib/duration';
import { STATUS_LABELS, type Task } from '../../types';
import type { Command, Param } from '../types';
import { courseTag, statusDot, taskPreview } from './shared';
import { runSlots } from './slots';

/**
 * `[focus] [task] ⇥ [work] ⇥ [pause]` (also pomodoro)
 *
 * A pomodoro on one task in the island: work time in the course's colour,
 * then pause time in a calm one, cycling until stopped. Both lengths are
 * optional (25 and 5 min). A To do task moves to Doing when it starts.
 */

const PARAMS: Param[] = [
  { name: 'task', kind: 'task', placeholder: 'task' },
  { name: 'work', kind: 'duration', placeholder: 'work time', optional: true },
  { name: 'pause', kind: 'duration', placeholder: 'pause time', optional: true },
];

const DEFAULT_WORK = 25 * 60_000;
const DEFAULT_PAUSE = 5 * 60_000;

const focusable = (t: Task) => t.status !== 'done' && t.status !== 'old';

export const focusCommand: Command = {
  id: 'focus',
  aliases: ['focus', 'pomodoro'],
  title: 'Focus on a task',
  usage: 'task ⇥ work ⇥ pause',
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
        const w = get('work');
        const p = get('pause');
        const work = w ? parseDurationMs(w.label) : DEFAULT_WORK;
        const pause = p ? parseDurationMs(p.label) : DEFAULT_PAUSE;
        if (!task || work === null || pause === null) {
          return problem ? { key: 'none', score: 0, icon: <Icon name="timer" size={15} />, title: `${problem[0].toUpperCase()}${problem.slice(1)}` } : null;
        }
        const moves = task.status === 'todo' || task.status === 'backlog';
        const label = `${formatDuration(work)} focus, ${formatDuration(pause)} pause · first break ${clockTime(Date.now() + work)}${moves ? ` · ${STATUS_LABELS[task.status]} → ${STATUS_LABELS.in_progress}` : ''}`;
        return {
          key: task.id,
          score: 1,
          icon: <Icon name="timer" size={15} />,
          title: `Focus on “${task.title}”: ${formatDuration(work)} work, ${formatDuration(pause)} pause`,
          preview: taskPreview(ctx, task, label, moves ? { status: 'in_progress' } : undefined),
          chip: 'focus',
          onSelect: () => ctx.actions.startFocus(task.id, work, pause),
        };
      },
      suggestion(c, param) {
        if (param.kind === 'duration') {
          const ms = parseDurationMs(c.pill.label) ?? 0;
          return {
            icon: <Icon name="timer" size={15} />,
            title: c.pill.label,
            subtitle: param.name === 'work' ? `break at ${clockTime(Date.now() + ms)}` : `then ${formatDuration(ms)} pause`,
          };
        }
        const task = ctx.tasks.find((t) => t.id === c.pill.id)!;
        return { icon: statusDot(task), title: task.title, subtitle: STATUS_LABELS[task.status], meta: courseTag(ctx, task) };
      },
      suggestionTitle: (param, others) => (param.kind === 'duration' ? (param.name === 'work' ? 'Work time' : 'Pause time') : others ? 'Other matches' : 'Choose a task'),
    }),
};
