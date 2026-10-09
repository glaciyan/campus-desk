import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { STATUS_LABELS, type Course, type Status, type Task } from '../types';
import TaskCard from './TaskCard';
import Icon from './Icons';

interface Props {
  status: Status;
  tasks: Task[];
  courseById: Map<string, Course>;
  isOver: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onEdit: (task: Task) => void;
  onAddTask: (status: Status) => void;
  onArchiveDone?: () => void;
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
  onArchiveDone,
}: Props) {
  const { setNodeRef } = useDroppable({ id: status });

  if (collapsed) {
    return (
      <section
        ref={setNodeRef}
        className={`column column--collapsed${isOver ? ' column--over' : ''}`}
        data-status={status}
      >
        <button
          type="button"
          className="column__collapsed-head"
          onClick={onToggleCollapsed}
          title={`Expand ${STATUS_LABELS[status]}`}
        >
          <span className="column__dot" />
          <span className="column__count">{tasks.length}</span>
          <span className="column__collapsed-label">{STATUS_LABELS[status]}</span>
        </button>
      </section>
    );
  }

  return (
    <section
      ref={setNodeRef}
      className={`column${isOver ? ' column--over' : ''}`}
      data-status={status}
    >
      <header className="column__head">
        <span className="column__dot" />
        <h2 className="column__name">{STATUS_LABELS[status]}</h2>
        <span className="column__count">{tasks.length}</span>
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
            />
          ))}
          {tasks.length === 0 && <p className="column__empty">Drop tasks here</p>}
          <button type="button" className="column__add-card" onClick={() => onAddTask(status)}>
            <Icon name="plus" size={14} />
            Add task
          </button>
          {onArchiveDone && (
            <button type="button" className="column__add-card" onClick={onArchiveDone}>
              <Icon name="chevrons-right" size={14} />
              Move all Done here
            </button>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
