import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { STATUS_LABELS, statusColor, type Course, type Status, type Task } from '../types';
import TaskCard from './TaskCard';
import { deadlineState } from '../lib/dates';
import Icon, { type IconName } from './Icons';
import Dot from './Dot';

// A column-level bulk action, rendered as an icon button in the column header.
// Actions with showCollapsed also appear in the collapsed column rail.
export interface ColumnAction {
  id: string;
  label: string;
  icon: IconName;
  danger?: boolean;
  showCollapsed?: boolean;
  onRun: () => void;
}

interface Props {
  status: Status;
  tasks: Task[];
  courseById: Map<string, Course>;
  isOver: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  actions?: ColumnAction[];
  /** The Backlog: one-line cards with a "To do" button (onPull). */
  compact?: boolean;
  onPull?: (task: Task) => void;
}

export default function Column({
  status,
  tasks,
  courseById,
  isOver,
  collapsed,
  onToggleCollapsed,
  onEdit,
  onAddTask,
  actions,
  compact = false,
  onPull,
}: Props) {
  const { setNodeRef } = useDroppable({ id: status });
  const variant = compact ? ' column--compact' : '';

  if (collapsed) {
    // A shut tray must not hide a deadline: red/amber counts on the rail.
    const late = compact ? tasks.filter((t) => deadlineState(t.deadline, t.status) === 'overdue').length : 0;
    const soon = compact ? tasks.filter((t) => deadlineState(t.deadline, t.status) === 'soon').length : 0;
    return (
      <section
        ref={setNodeRef}
        className={`column column--collapsed${variant}${isOver ? ' column--over' : ''}`}
        data-status={status}
      >
        <button
          type="button"
          className="column__collapsed-head"
          onClick={onToggleCollapsed}
          title={`Expand ${STATUS_LABELS[status]}`}
        >
          <Dot color={statusColor(status)} />
          <span className="column__count">{tasks.length}</span>
          {late > 0 && (
            <span className="column__urgent" data-deadline="overdue" title={`${late} overdue`}>
              {late}
            </span>
          )}
          {soon > 0 && (
            <span className="column__urgent" data-deadline="soon" title={`${soon} due soon`}>
              {soon}
            </span>
          )}
          <span className="column__collapsed-label">{STATUS_LABELS[status]}</span>
        </button>
        {actions
          ?.filter((action) => action.showCollapsed)
          .map((action) => (
            <button
              key={action.id}
              type="button"
              className={`column__collapsed-action${
                action.danger ? ' column__action--danger' : ''
              }`}
              onClick={action.onRun}
              aria-label={action.label}
              title={action.label}
            >
              <Icon name={action.icon} size={14} />
            </button>
          ))}
      </section>
    );
  }

  return (
    <section
      ref={setNodeRef}
      className={`column${variant}${isOver ? ' column--over' : ''}`}
      data-status={status}
    >
      <header className="column__head">
        <Dot color={statusColor(status)} />
        <h2 className="column__name">{STATUS_LABELS[status]}</h2>
        <span className="column__count">{tasks.length}</span>
        {actions?.map((action) => (
          <button
            key={action.id}
            type="button"
            className={`column__action${action.danger ? ' column__action--danger' : ''}`}
            onClick={action.onRun}
            aria-label={action.label}
            title={action.label}
          >
            <Icon name={action.icon} size={14} />
          </button>
        ))}
        <button
          type="button"
          className="column__collapse"
          onClick={onToggleCollapsed}
          aria-label={`Collapse ${STATUS_LABELS[status]}`}
          title="Collapse column"
        >
          <Icon name="chevrons-right" size={14} />
        </button>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="column__list">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              course={courseById.get(task.courseId)}
              onEdit={onEdit}
              compact={compact}
              onPull={onPull}
            />
          ))}
          {tasks.length === 0 && <p className="column__empty">Drop tasks here</p>}
          <button type="button" className="column__add-card" onClick={() => onAddTask(status)}>
            <Icon name="plus" size={14} />
            {compact ? 'Add to backlog' : 'Add task'}
          </button>
        </div>
      </SortableContext>
    </section>
  );
}
