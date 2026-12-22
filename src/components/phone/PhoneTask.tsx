import { t } from '../../i18n';
import { cx } from '../../lib/cx';
import { deadlineState, formatDeadline, relativeDeadline } from '../../lib/dates';
import { subtaskProgress } from '../../lib/subtasks';
import type { Course, Status, Task } from '../../types';
import Dot from '../Dot';
import Icon from '../Icons';

interface Props {
  task: Task;
  course?: Course;
  onOpen: (task: Task) => void;
  /** Off to Done, or from Done back to To do. */
  onCheck: (task: Task) => void;
  onMove: (task: Task, status: Status) => void;
}

/** A task on the phone: check it off on the left, open it in the middle, move it one step closer on the right. */
export default function PhoneTask({ task, course, onOpen, onCheck, onMove }: Props) {
  const done = task.status === 'done';
  const progress = subtaskProgress(task);
  const state = deadlineState(task.deadline, task.status);
  const near = state === 'soon' || state === 'overdue';
  return (
    <li className={cx('ptask', done && 'ptask--done')} data-task-id={task.id}>
      <button
        type="button"
        className="ptask__check"
        aria-label={t(done ? 'phone.uncheck' : 'phone.check', { title: task.title })}
        onClick={() => onCheck(task)}
      >
        <span>{done && <Icon name="check" size={13} />}</span>
      </button>
      <button type="button" className="ptask__open" onClick={() => onOpen(task)}>
        <span className="ptask__title">{task.title}</span>
        {(course || task.deadline || progress) && (
          <span className="ptask__meta">
            {course && (
              <span className="ptask__course">
                <Dot size="sm" color={course.color} />
                <span>{course.name}</span>
              </span>
            )}
            {task.deadline && (
              <span className="ptask__due" data-deadline={state}>
                {near ? relativeDeadline(task.deadline) : formatDeadline(task.deadline)}
              </span>
            )}
            {progress && (
              <span aria-label={t('card.subtasksDone', { done: progress.done, total: progress.total })}>
                {progress.done}/{progress.total}
              </span>
            )}
          </span>
        )}
      </button>
      {task.status === 'todo' && (
        <button type="button" className="ptask__move" aria-label={t('phone.pickLabel', { title: task.title })} onClick={() => onMove(task, 'in_progress')}>
          <Icon name="arrow-right" size={17} />
        </button>
      )}
      {task.status === 'backlog' && (
        <button type="button" className="ptask__move" aria-label={t('card.moveToTodo', { title: task.title })} onClick={() => onMove(task, 'todo')}>
          <Icon name="arrow-right" size={17} />
        </button>
      )}
    </li>
  );
}
