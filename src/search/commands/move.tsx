import Icon from '../../components/Icons';
import { shiftISO } from '../../lib/dateParse';
import { t } from '../../i18n';
import { formatDeadline } from '../../lib/dates';
import type { Task } from '../../types';
import { parseDuration } from '../args';
import type { Command, Param } from '../types';
import { statusDot, taskPreview, taskSuggestion } from './shared';
import { makeParam, runSlots } from './slots';

/**
 * `[move] [task] ⇥ [date]` (also postpone, reschedule)
 *
 * The date slot takes a date (`friday`, `16 oct`, `tomo`) or a duration
 * relative to the current deadline (`by 2 days`, `1 week`). Typed text
 * resolves to its best match, shown in the preview row; Enter moves exactly
 * that.
 */

const PARAMS: Param[] = [makeParam('task', 'task', 'param.task'), makeParam('when', 'when', 'param.date')];

const movable = (t: Task) => t.status !== 'old' && t.status !== 'done';

export const moveCommand: Command = {
  id: 'move',
  aliases: ['move', 'postpone', 'reschedule', 'verschieben', 'verlegen'],
  get title() {
    return t('cmd.move.title');
  },
  get usage() {
    return t('cmd.move.usage');
  },
  icon: 'arrow-right',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: t('cmd.move.group'),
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
        const deadline = when.kind === 'date' ? when.id : shiftISO(task.deadline, parseDuration(when.label) ?? 0);
        const from = task.deadline ? t('deadline.due', { date: formatDeadline(task.deadline) }) : t('deadline.noDeadline');
        return {
          key: `move-${task.id}`,
          score: 1,
          icon: statusDot(task),
          title: t('cmd.move.to', { title: task.title, date: formatDeadline(deadline) }),
          preview: taskPreview(ctx, task, t('cmd.move.change', { from, to: formatDeadline(deadline) }), { deadline }),
          chip: t('chip.moveTo', { date: formatDeadline(deadline) }),
          onSelect: () => ctx.actions.updateTask(task.id, { deadline }),
        };
      },
      suggestion(c, param) {
        if (param.kind === 'task') {
          return taskSuggestion(ctx, c, (task) => (task.deadline ? t('deadline.due', { date: formatDeadline(task.deadline) }) : t('deadline.noDeadline')));
        }
        return {
          icon: <Icon name="calendar" size={15} />,
          title: c.pill.label,
          subtitle: c.pill.kind === 'date' ? t('cmd.move.newDeadline') : t('cmd.move.fromCurrent'),
        };
      },
      suggestionTitle: (p, others) => (p.kind === 'task' ? (others ? t('cmd.otherMatches') : t('cmd.chooseTask')) : t('cmd.move.date')),
    }),
};
