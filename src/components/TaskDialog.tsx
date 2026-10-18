import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  STATUSES,
  STATUS_COLORS,
  STATUS_LABELS,
  type Course,
  type Status,
  type Subtask,
  type Task,
} from '../types';
import { createTask } from '../lib/tasks';
import { withSubtasks } from '../lib/subtasks';
import Icon from './Icons';
import DatePicker from './DatePicker';
import Select from './Select';
import SubtaskList from './SubtaskList';

interface Props {
  task: Task | null;
  initialStatus: Status;
  initialDeadline?: string;
  courses: Course[];
  onDelete: (id: string) => void;
  onClose: () => void;
  onSave: (task: Task) => void;
  /** An existing task's checklist saves at once, without Save. */
  onSubtasks: (id: string, subtasks: Subtask[]) => void;
}

export default function TaskDialog({
  task,
  initialStatus,
  initialDeadline = '',
  courses,
  onDelete,
  onClose,
  onSave,
  onSubtasks,
}: Props) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [deadline, setDeadline] = useState(task?.deadline ?? initialDeadline);
  const [status, setStatus] = useState<Status>(task?.status ?? initialStatus);
  const [courseId, setCourseId] = useState(task?.courseId ?? '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(task?.subtasks ?? []);

  const changeSubtasks = (next: Subtask[]) => {
    setSubtasks(next);
    if (task) onSubtasks(task.id, next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave(
      withSubtasks(
        createTask({
          ...(task && { id: task.id, createdAt: task.createdAt }),
          title: title.trim(),
          description: description.trim(),
          deadline,
          status,
          courseId,
        }),
        subtasks
      )
    );
    onClose();
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className="modal__head modal__head--task">
          <h2>{task ? 'Edit task' : 'New task'}</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="task-group">
          <label className="field field--title">
            <span className="sr-only">Title</span>
            <span
              className="title-field"
              style={{ '--stripe': courses.find((c) => c.id === courseId)?.color } as CSSProperties}
            >
              <span className="title-field__stripe" />
              <input
                className="input-title"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Problem set 4"
              />
            </span>
          </label>

          <label className="field">
            <span className="sr-only">Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Details (Markdown supported)"
            />
          </label>
        </div>

        <div className="task-group">
          <SubtaskList subtasks={subtasks} onChange={changeSubtasks} />
        </div>

        <div className="task-group">
          <div className="field-row">
            <div className="field">
              <span>Deadline</span>
              <DatePicker value={deadline} onChange={setDeadline} />
            </div>
            <div className="field">
              <span>Status</span>
              <Select
                value={status}
                onChange={(v) => setStatus(v as Status)}
                options={STATUSES.map((s) => ({
                  value: s,
                  label: STATUS_LABELS[s],
                  color: STATUS_COLORS[s],
                }))}
              />
            </div>
          </div>

          <div className="field">
            <span>Course</span>
            <Select
              value={courseId}
              onChange={setCourseId}
              options={[
                { value: '', label: 'No course' },
                ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color })),
              ]}
            />
          </div>
        </div>

        <footer className="modal__foot">
          {task && (
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => {
                onDelete(task.id);
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={!title.trim()}>
            Save
          </button>
        </footer>
      </form>
    </div>
  );
}
