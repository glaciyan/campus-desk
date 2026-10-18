import type { CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Course, Task } from '../types';
import { deadlineState, formatDeadline, relativeDeadline } from '../lib/dates';
import { subtaskProgress } from '../lib/subtasks';
import Markdown from './Markdown';
import Icon from './Icons';
import { SubtaskBar } from './SubtaskList';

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
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`card-slot${isDragging ? ' card-slot--dragging' : ''}`}
      {...attributes}
      {...listeners}
    >
      <CardView task={task} course={course} onEdit={onEdit} compact={compact} onPull={onPull} />
    </div>
  );
}

export function CardView({ task, course, onEdit, overlay, compact, onPull }: CardProps) {
  const state = deadlineState(task.deadline, task.status);
  const progress = subtaskProgress(task);
  const progressLabel = progress && `${progress.done} of ${progress.total} subtasks done`;

  if (compact) {
    return (
      <article
        className={`card card--compact${overlay ? ' card--overlay' : ''}`}
        data-task-id={task.id}
        data-deadline={state}
        title={task.title}
        onClick={onEdit ? () => onEdit(task) : undefined}
      >
        <span
          className="card__dot"
          style={course ? ({ '--course-color': course.color } as CSSProperties) : undefined}
        />
        <h3 className="card__title">{task.title}</h3>
        {progress && (
          <span
            className={`card__sub-count${progress.done === progress.total ? ' card__sub-count--all' : ''}`}
            aria-label={progressLabel ?? undefined}
          >
            {progress.done}/{progress.total}
          </span>
        )}
        {task.deadline && (
          <span className="card__date" data-deadline={state}>
            {formatDeadline(task.deadline)}
          </span>
        )}
        {onPull && (
          <button
            type="button"
            className="card__pull"
            aria-label={`Move “${task.title}” to To do`}
            // Not a drag handle and not a click on the card.
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onPull(task);
            }}
          >
            To do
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
        <span className="card__course" style={{ '--course-color': course.color } as CSSProperties}>
          {course.name}
        </span>
      )}
      <h3 className="card__title">{task.title}</h3>
      {task.description && (
        <p className="card__desc">
          <Markdown text={task.description} />
        </p>
      )}
      {progress && (
        <div
          className={`card__subtasks${progress.done === progress.total ? ' card__subtasks--all' : ''}`}
          aria-label={progressLabel ?? undefined}
        >
          <Icon name="checklist" size={14} />
          <SubtaskBar done={progress.done} total={progress.total} />
          <span>
            {progress.done}/{progress.total}
          </span>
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
}
