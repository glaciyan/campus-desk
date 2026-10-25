import { memo } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { t } from '../i18n';
import { STATUS_LABELS, statusColor, type Course, type Status, type Task } from '../types';
import TaskCard from './TaskCard';
import { deadlineState } from '../lib/dates';
import Icon, { type IconName } from './Icons';
import Dot from './Dot';
import IconButton from './IconButton';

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
  onToggleCollapsed: (status: Status) => void;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  actions?: ColumnAction[];
  /** The Backlog: one-line cards with a "To do" button (onPull). */
  compact?: boolean;
  onPull?: (task: Task) => void;
}

/**
 * One column. Its drop target is the lane around it, which runs the board's full
 * height, so the space under a short column is still "the end of this column".
 * Memoised: while a card is held only the columns it passes re-render.
 */
export default memo(function Column({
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
      <div ref={setNodeRef} className="board__lane">
        <section
          className={`column column--collapsed${variant}${isOver ? ' column--over' : ''}`}
          data-status={status}
        >
          <button
            type="button"
            className="column__collapsed-head"
            onClick={() => onToggleCollapsed(status)}
            title={t('column.expand', { status: STATUS_LABELS[status] })}
          >
            <Dot color={statusColor(status)} />
            <span className="column__count">{tasks.length}</span>
            {late > 0 && (
              <span className="column__urgent" data-deadline="overdue" title={t('column.overdue', { count: late })}>
                {late}
              </span>
            )}
            {soon > 0 && (
              <span className="column__urgent" data-deadline="soon" title={t('column.dueSoon', { count: soon })}>
                {soon}
              </span>
            )}
            <span className="column__collapsed-label">{STATUS_LABELS[status]}</span>
          </button>
          {actions
            ?.filter((action) => action.showCollapsed)
            .map((action) => (
              <IconButton
                key={action.id}
                className="column__collapsed-action"
                icon={action.icon}
                label={action.label}
                size={14}
                danger={action.danger}
                onClick={action.onRun}
              />
            ))}
        </section>
      </div>
    );
  }

  return (
    <div ref={setNodeRef} className="board__lane">
      <section className={`column${variant}${isOver ? ' column--over' : ''}`} data-status={status}>
        <header className="column__head">
          <Dot color={statusColor(status)} />
          <h2 className="column__name">{STATUS_LABELS[status]}</h2>
          <span className="column__count">{tasks.length}</span>
          {actions?.map((action) => (
            <IconButton key={action.id} icon={action.icon} label={action.label} size={14} danger={action.danger} onClick={action.onRun} />
          ))}
          <IconButton
            icon="chevrons-left"
            label={t('column.collapse', { status: STATUS_LABELS[status] })}
            size={14}
            title={t('column.collapseTitle')}
            onClick={() => onToggleCollapsed(status)}
          />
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
            {tasks.length === 0 && <p className="column__empty">{t('column.drop')}</p>}
            <button type="button" className="column__add-card" onClick={() => onAddTask(status)}>
              <Icon name="plus" size={14} />
              {compact ? t('column.addBacklog') : t('column.addTask')}
            </button>
          </div>
        </SortableContext>
      </section>
    </div>
  );
});
