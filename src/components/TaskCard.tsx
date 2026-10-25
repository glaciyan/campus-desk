import { memo, type CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { t } from '../i18n';
import type { Course, Task } from '../types';
import { deadlineState, formatDeadline, relativeDeadline } from '../lib/dates';
import { subtaskProgress } from '../lib/subtasks';
import Markdown from './Markdown';
import Icon from './Icons';
import Dot from './Dot';
import CoursePill from './CoursePill';
import { SubtaskBar } from './SubtaskList';
import { openOnEnter } from '../lib/dnd';

interface CardProps {
  task: Task;
  course?: Course;
  onEdit?: (task: Task) => void;
  overlay?: boolean;
  /** One line (the Backlog): course dot, title, short date. */
  compact?: boolean;
  /** Compact cards only: the hover button that moves the card to To do. */
  onPull?: (task: Task) => void;
}

export default function TaskCard(props: CardProps) {
  if (props.overlay) return <CardView {...props} />;
  return <SortableCard {...props} />;
}

function SortableCard({ task, course, onEdit, compact, onPull }: CardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    attributes: { roleDescription: t('dnd.roleTask') },
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      // While held, the slot is the outline of where the card lands.
      className={`card-slot${isDragging ? ' card-slot--dragging' : ''}`}
      aria-label={task.title}
      {...attributes}
      {...listeners}
      onKeyDown={openOnEnter(listeners?.onKeyDown, onEdit && (() => onEdit(task)), isDragging)}
    >
      <CardView task={task} course={course} onEdit={onEdit} compact={compact} onPull={onPull} />
    </div>
  );
}

/** The card itself. Memoised: a drag re-renders the slots around it, not its content. */
export const CardView = memo(function CardView({ task, course, onEdit, overlay, compact, onPull }: CardProps) {
  const state = deadlineState(task.deadline, task.status);
  const progress = subtaskProgress(task);
  const allDone = progress?.done === progress?.total;
  const count = progress && (
    <span className="card__sub-count" data-all={allDone} aria-label={t('card.subtasksDone', { done: progress.done, total: progress.total })}>
      {progress.done}/{progress.total}
    </span>
  );

  if (compact) {
    return (
      <article
        className={`card card--compact${overlay ? ' card--overlay' : ''}`}
        data-task-id={task.id}
        data-deadline={state}
        title={task.title}
        onClick={onEdit ? () => onEdit(task) : undefined}
      >
        <Dot size="sm" color={course?.color} />
        <h3 className="card__title truncate">{task.title}</h3>
        {count}
        {task.deadline && (
          <span className="card__date" data-deadline={state}>
            {formatDeadline(task.deadline)}
          </span>
        )}
        {onPull && (
          <button
            type="button"
            className="card__pull"
            aria-label={t('card.moveToTodo', { title: task.title })}
            // Not a drag handle and not a click on the card.
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPull(task);
            }}
          >
            {t('card.toTodo')}
            <Icon name="arrow-right" size={11} />
          </button>
        )}
      </article>
    );
  }

  return (
    <article
      className={`card${overlay ? ' card--overlay' : ''}`}
      data-task-id={task.id}
      data-deadline={state}
      onClick={onEdit ? () => onEdit(task) : undefined}
    >
      {course && (
        <CoursePill color={course.color}>{course.name}</CoursePill>
      )}
      <h3 className="card__title">{task.title}</h3>
      {task.description && (
        <p className="card__desc">
          <Markdown text={task.description} />
        </p>
      )}
      {progress && (
        <div className="card__subtasks">
          <Icon name="checklist" size={14} />
          <SubtaskBar done={progress.done} total={progress.total} />
          {count}
        </div>
      )}
      {task.deadline && (
        <span className="card__deadline" data-deadline={state}>
          {formatDeadline(task.deadline)}
          <span className="card__deadline-rel">{relativeDeadline(task.deadline)}</span>
        </span>
      )}
    </article>
  );
});
