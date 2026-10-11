import type { IconName } from '../../components/Icons';
import { STATUS_LABELS, type Status, type Task } from '../../types';
import type { Command, Param } from '../types';
import { courseTag, statusDot, taskPreview } from './shared';
import { runSlots } from './slots';

/**
 * `[done] [task]` · `[doing] [task]` · `[reopen] [task]`
 *
 * Typed text in the task slot resolves to the best matching task (the
 * preview row), Enter applies it; the other matches are listed below and run
 * the same way. With nothing typed, the list only picks a task.
 */

const PARAMS: Param[] = [{ name: 'task', kind: 'task', placeholder: 'task' }];

const canSetStatus = (status: Status) => (t: Task) =>
  status === 'todo' ? t.status === 'done' || t.status === 'old' : t.status !== status && t.status !== 'old' && t.status !== 'done';

function statusCommand(id: string, status: Status, aliases: string[], title: string, icon: IconName): Command {
  const verb = status === 'todo' ? 'reopen' : STATUS_LABELS[status].toLowerCase();
  return {
    id,
    aliases,
    title,
    usage: 'task',
    icon,
    params: PARAMS,
    run: (ctx, at) =>
      runSlots(ctx, at, {
        params: PARAMS,
        title,
        accept: canSetStatus(status),
        dedupeTop: true,
        preview(get, problem) {
          const task = ctx.tasks.find((t) => t.id === get('task')?.id);
          if (!task) {
            return problem ? { key: 'none', score: 0, icon: statusDot({ status } as Task), title: `${problem[0].toUpperCase()}${problem.slice(1)}` } : null;
          }
          return {
            key: task.id,
            score: 1,
            icon: statusDot(task),
            title: `Mark “${task.title}” ${status === 'todo' ? 'as to do' : STATUS_LABELS[status].toLowerCase()}`,
            preview: taskPreview(ctx, task, `${STATUS_LABELS[task.status]} → ${STATUS_LABELS[status]}`, { status }),
            chip: verb,
            onSelect: () => ctx.actions.updateTask(task.id, { status }),
          };
        },
        suggestion(c) {
          const task = ctx.tasks.find((t) => t.id === c.pill.id)!;
          return { icon: statusDot(task), title: task.title, subtitle: STATUS_LABELS[task.status], meta: courseTag(ctx, task) };
        },
        suggestionTitle: (_, others) => (others ? 'Other matches' : 'Choose a task'),
      }),
  };
}

export const doneCommand = statusCommand('done', 'done', ['done', 'finish'], 'Mark a task done', 'check');
export const doingCommand = statusCommand('doing', 'in_progress', ['doing', 'start'], 'Start a task', 'play');
export const reopenCommand = statusCommand('reopen', 'todo', ['reopen'], 'Reopen a task', 'undo');
