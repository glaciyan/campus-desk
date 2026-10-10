import { useEffect, useState, type FormEvent } from 'react';
import {
  STATUSES,
  STATUS_COLORS,
  STATUS_LABELS,
  type Course,
  type Status,
  type Task,
} from '../types';
import { uid } from '../seed';
import Icon from './Icons';
import DatePicker from './DatePicker';
import Select from './Select';

interface Props {
  task: Task | null;
  initialStatus: Status;
  initialDeadline?: string;
  courses: Course[];
  onDelete: (id: string) => void;
  onClose: () => void;
  onSave: (task: Task) => void;
}

export default function TaskDialog({
  task,
  initialStatus,
  initialDeadline = '',
  courses,
  onDelete,
  onClose,
  onSave,
}: Props) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [deadline, setDeadline] = useState(task?.deadline ?? initialDeadline);
  const [status, setStatus] = useState<Status>(task?.status ?? initialStatus);
  const [courseId, setCourseId] = useState(task?.courseId ?? '');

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
    onSave({
      id: task?.id ?? uid('t'),
      title: title.trim(),
      description: description.trim(),
      deadline,
      status,
      courseId,
      createdAt: task?.createdAt ?? Date.now(),
    });
    onClose();
  };

  return (
    <div className="modal__backdrop" onMouseDown={onClose}>
      <form className="modal" onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className="modal__head">
          <h2>{task ? 'Edit task' : 'New task'}</h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <label className="field">
          <span>Title</span>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Problem set 4"
          />
        </label>

        <label className="field">
          <span>Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional details"
          />
          <span className="field__hint">
            Markdown: <strong>**bold**</strong>, <em>*italic*</em>, <code></code>,
            <code>[link](https://example.com)</code>
          </span>
        </label>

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
