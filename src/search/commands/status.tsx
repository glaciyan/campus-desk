import type { IconName } from '../../components/Icons';
import { t, type MessageKey } from '../../i18n';
import { STATUS_LABELS, type Status, type Task } from '../../types';
import type { Command, Param } from '../types';
import { statusDot, taskPreview, taskSuggestion } from './shared';
import { makeParam, runSlots } from './slots';

/**
 * `[done] [task]` · `[doing] [task]` · `[reopen] [task]` · `[backlog] [task]`
 *
 * Typed text in the task slot resolves to the best matching task (the
 * preview row), Enter applies it; the other matches are listed below and run
 * the same way. With nothing typed, the list only picks a task.
 */

const PARAMS: Param[] = [makeParam('task', 'task', 'param.task')];

// reopen (-> To do) takes closed and Backlog tasks, backlog takes To do and
// Doing ones, done/doing any other open task.
const canSetStatus = (status: Status) => (t: Task) =>
  status === 'todo'
    ? t.status === 'done' || t.status === 'old' || t.status === 'backlog'
    : status === 'backlog'
      ? t.status === 'todo' || t.status === 'in_progress'
      : t.status !== status && t.status !== 'old' && t.status !== 'done';

const markTitle = (status: Status, title: string) => t(`cmd.status.${status === 'old' ? 'done' : status}`, { title });

function statusCommand(id: string, status: Status, aliases: string[], title: MessageKey, icon: IconName): Command {
  return {
    id,
    aliases,
    get title() {
      return t(title);
    },
    get usage() {
      return t('cmd.status.usage');
    },
    icon,
    params: PARAMS,
    run: (ctx, at) =>
      runSlots(ctx, at, {
        params: PARAMS,
        title: t(title),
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
            title: markTitle(status, task.title),
            preview: taskPreview(ctx, task, `${STATUS_LABELS[task.status]} → ${STATUS_LABELS[status]}`, { status }),
            chip: t(`chip.${status === 'old' ? 'done' : status}`),
            onSelect: () => ctx.actions.updateTask(task.id, { status }),
          };
        },
        suggestion(c) {
          return taskSuggestion(ctx, c);
        },
        suggestionTitle: (_, others) => (others ? t('cmd.otherMatches') : t('cmd.chooseTask')),
      }),
  };
}

export const doneCommand = statusCommand('done', 'done', ['done', 'finish', 'erledigt', 'fertig'], 'cmd.done.title', 'check');
export const doingCommand = statusCommand('doing', 'in_progress', ['doing', 'start', 'starten', 'anfangen'], 'cmd.doing.title', 'play');
export const reopenCommand = statusCommand('reopen', 'todo', ['reopen', 'pull', 'öffnen', 'holen'], 'cmd.reopen.title', 'undo');
export const backlogCommand = statusCommand('backlog', 'backlog', ['backlog', 'later', 'someday', 'später', 'irgendwann'], 'cmd.backlog.title', 'to-backlog');
