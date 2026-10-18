import { createContext, useContext, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Course, Task } from '../types';
import { deadlineState, formatDeadline, relativeDeadline } from '../lib/dates';
import DatePicker from './DatePicker';
import Select from './Select';
import { subtaskProgress } from '../lib/subtasks';
import Markdown from './Markdown';
import Icon from './Icons';
import { SubtaskBar } from './SubtaskList';

/**
 * Quick edits on board cards (Workspace provides it around the Board): the
 * course pill and the deadline footer open their pickers, and the progress
 * row ticks off the next subtask. Cards elsewhere (calendar, island, search
 * previews, the drag overlay) stay plain.
 */
export interface CardEdit {
  courses: Course[];
  patch: (id: string, patch: Partial<Task>) => void;
  toggleSubtask: (task: Task, subtaskId: string) => void;
}

export const CardEditContext = createContext<CardEdit | null>(null);

const stop = (e: SyntheticEvent) => e.stopPropagation();

/** Not a drag handle and not a click that opens the task (portaled popovers bubble here too). */
function Quick({ children }: { children: ReactNode }) {
  return (
    <span className="card__quick" onPointerDown={stop} onClick={stop} onKeyDown={stop}>
      {children}
    </span>
  );
}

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
  const edit = useContext(CardEditContext);
  const quick = overlay || compact ? null : edit;
  const progress = subtaskProgress(task);
  const next = task.subtasks?.find((s) => !s.done);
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
      {course &&
        (quick ? (
          <Quick>
            <Select
              value={task.courseId}
              onChange={(courseId) => quick.patch(task.id, { courseId })}
              options={[
                { value: '', label: 'No course' },
                ...quick.courses.map((c) => ({ value: c.id, label: c.name, color: c.color })),
              ]}
              trigger={{
                className: 'card__course card__course--button',
                style: { '--course-color': course.color } as CSSProperties,
                'aria-label': `Course: ${course.name}`,
                children: course.name,
              }}
            />
          </Quick>
        ) : (
          <span className="card__course" style={{ '--course-color': course.color } as CSSProperties}>
            {course.name}
          </span>
        ))}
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
          <span className="card__progress">
            <Icon name="checklist" size={14} />
            <SubtaskBar done={progress.done} total={progress.total} />
            <span>
              {progress.done}/{progress.total}
            </span>
          </span>
          {quick && next && (
            // Shown instead of the bar while the card is hovered: tick off the next subtask.
            <Quick>
              <span className="card__next">
                <button
                  type="button"
                  className="card__next-check"
                  aria-label={`Mark “${next.title}” done`}
                  onClick={() => quick.toggleSubtask(task, next.id)}
                />
                <span className="card__next-title">{next.title}</span>
                <span>
                  {progress.done}/{progress.total}
                </span>
              </span>
            </Quick>
          )}
        </div>
      )}
      {task.deadline &&
        (quick ? (
          <Quick>
            <DatePicker
              value={task.deadline}
              onChange={(deadline) => quick.patch(task.id, { deadline })}
              trigger={
                {
                  className: 'card__deadline card__deadline--button',
                  'data-deadline': state,
                  'aria-label': `Deadline: ${formatDeadline(task.deadline)}`,
                  children: (
                    <>
                      {formatDeadline(task.deadline)}
                      <span className="card__deadline-rel">{relativeDeadline(task.deadline)}</span>
                    </>
                  ),
                } as ButtonHTMLAttributes<HTMLButtonElement>
              }
            />
          </Quick>
        ) : (
          <span className="card__deadline" data-deadline={state}>
            {formatDeadline(task.deadline)}
            <span className="card__deadline-rel">{relativeDeadline(task.deadline)}</span>
          </span>
        ))}
    </article>
  );
}
