import Icon from '../components/Icons';
import { CardView } from '../components/TaskCard';
import type { Course, Task } from '../types';
import { NOTICE_GREEN } from './notice';
import { startJob, type JobKind } from './store';
import { IslandButton } from './ui';

/**
 * "Task created": the island drops down further than usual and shows the new
 * card itself, so you see where it went (course, deadline) even when the
 * board doesn't show it. Clicking the card (or Open) opens the task.
 * Ephemeral like every notice: it holds the task and a callback.
 */

export interface TaskNoticeState {
  task: Task;
  course: Course | null;
  open: (task: Task) => void;
  expiresAt: number;
}

export const taskNoticeJob: JobKind<TaskNoticeState> = {
  id: 'task-notice',
  view: (s) => ({
    glyph: (
      <span className="island__badge" style={{ color: NOTICE_GREEN }}>
        <Icon name="plus" size={14} />
      </span>
    ),
    text: 'Added',
    textColor: NOTICE_GREEN,
    color: NOTICE_GREEN,
    label: `Task created: ${s.task.title}`,
    expiresAt: s.expiresAt,
  }),
  Expanded: ({ state: s, job }) => {
    const open = () => {
      s.open(s.task);
      job.end();
    };
    return (
      <div className="island__task">
        <span className="island__message-heading">{s.course ? `Task added to ${s.course.name}` : 'Task created'}</span>
        <div className="island__task-row">
          <div className="island__task-card">
            <CardView task={s.task} course={s.course ?? undefined} onEdit={open} />
          </div>
          <IslandButton label="Open task" primary onClick={open}>
            <Icon name="arrow-right" size={22} />
          </IslandButton>
        </div>
      </div>
    );
  },
};

/** Pops the island open on a just-created task. */
export function notifyTaskCreated(task: Task, course: Course | null, open: (task: Task) => void, ms = 6000) {
  return startJob(taskNoticeJob, { task, course, open, expiresAt: Date.now() + ms }, { show: 'expanded', ephemeral: true });
}
