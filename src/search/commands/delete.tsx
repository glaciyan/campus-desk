import type { Command, Param } from '../types';
import { statusDot, taskPreview, taskSuggestion } from './shared';
import { runSlots } from './slots';

/**
 * `[delete] [task]` (also remove, trash)
 *
 * Like the status commands: the typed text resolves to the best matching
 * task, Enter deletes it, the island offers Undo.
 */

const PARAMS: Param[] = [{ name: 'task', kind: 'task', placeholder: 'task' }];

export const deleteCommand: Command = {
  id: 'delete',
  aliases: ['delete', 'remove', 'trash'],
  title: 'Delete a task',
  usage: 'task',
  icon: 'trash',
  params: PARAMS,
  run: (ctx, at) =>
    runSlots(ctx, at, {
      params: PARAMS,
      title: 'Delete a task',
      dedupeTop: true,
      preview(get, problem) {
        const task = ctx.tasks.find((t) => t.id === get('task')?.id);
        if (!task) {
          return problem ? { key: 'none', score: 0, icon: null, title: `${problem[0].toUpperCase()}${problem.slice(1)}` } : null;
        }
        return {
          key: task.id,
          score: 1,
          icon: statusDot(task),
          title: `Delete “${task.title}”`,
          preview: taskPreview(ctx, task, 'Delete (Undo in the island)'),
          chip: 'delete',
          onSelect: () => ctx.actions.deleteTask(task.id),
        };
      },
      suggestion: (c) => taskSuggestion(ctx, c),
      suggestionTitle: (_, others) => (others ? 'Other matches' : 'Choose a task'),
    }),
};
