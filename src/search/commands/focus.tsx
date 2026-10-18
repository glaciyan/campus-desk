import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { clockTime, formatDuration, parseDurationMs } from '../../lib/duration';
import { STATUS_LABELS, type Task } from '../../types';
import type { Command, Param } from '../types';
import { taskPreview, taskSuggestion } from './shared';
import { makeParam, runSlots } from './slots';

/**
 * `[focus] [task] ⇥ [work] ⇥ [pause]` (also pomodoro)
 *
 * A pomodoro on one task in the island: work time in the course's colour,
 * then pause time in a calm one, cycling until stopped. Both lengths are
 * optional (25 and 5 min). A To do task moves to Doing when it starts.
 */

const PARAMS: Param[] = [
  makeParam('task', 'task', 'param.task'),
  makeParam('work', 'duration', 'param.work', true),
  makeParam('pause', 'duration', 'param.pause', true),
];

const DEFAULT_WORK = 25 * 60_000;
const DEFAULT_PAUSE = 5 * 60_000;

const focusable = (t: Task) => t.status !== 'done' && t.status !== 'old';

export const focusCommand: Command = {
  id: 'focus',
  aliases: ['focus', 'pomodoro', 'fokus'],
  get title() {
    return t('cmd.focus.title');
  },
  get usage() {
    return t('cmd.focus.usage');
  },
  icon: 'timer',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: t('cmd.focus.group'),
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
        const label =
          t('cmd.focus.preview', { work: formatDuration(work), pause: formatDuration(pause), time: clockTime(Date.now() + work) }) +
          (moves ? t('cmd.focus.moves', { from: STATUS_LABELS[task.status], to: STATUS_LABELS.in_progress }) : '');
        return {
          key: task.id,
          score: 1,
          icon: <Icon name="timer" size={15} />,
          title: t('cmd.focus.row', { title: task.title, work: formatDuration(work), pause: formatDuration(pause) }),
          preview: taskPreview(ctx, task, label, moves ? { status: 'in_progress' } : undefined),
          chip: t('chip.focus'),
          onSelect: () => ctx.actions.startFocus(task.id, work, pause),
        };
      },
      suggestion(c, param) {
        if (param.kind === 'duration') {
          const ms = parseDurationMs(c.pill.label) ?? 0;
          return {
            icon: <Icon name="timer" size={15} />,
            title: c.pill.label,
            subtitle: param.name === 'work' ? t('cmd.focus.breakAt', { time: clockTime(Date.now() + ms) }) : t('cmd.focus.thenPause', { duration: formatDuration(ms) }),
          };
        }
        return taskSuggestion(ctx, c);
      },
      suggestionTitle: (param, others) =>
        param.kind === 'duration' ? (param.name === 'work' ? t('cmd.focus.workTime') : t('cmd.focus.pauseTime')) : others ? t('cmd.otherMatches') : t('cmd.chooseTask'),
    }),
};
