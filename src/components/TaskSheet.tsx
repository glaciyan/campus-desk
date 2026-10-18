import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties } from 'react';
import { STATUSES, STATUS_COLORS, STATUS_LABELS, type Course, type Status, type Task } from '../types';
import { deadlineState, formatDeadlineLong, relativeDeadline } from '../lib/dates';
import { withSubtasks } from '../lib/subtasks';
import DatePicker from './DatePicker';
import Icon from './Icons';
import Select from './Select';
import SubtaskList from './SubtaskList';

interface Props {
  task: Task;
  courses: Course[];
  /** Every edit saves at once; there is no Save or Cancel. */
  onSave: (task: Task) => void;
  /** Undoable; the sheet closes because the task is gone. */
  onDelete: () => void;
  onClose: () => void;
}

const MOTION = { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' };

/**
 * The sheet laid over the task's card: scaled (evenly, so nothing stretches)
 * to the card's width and clipped to its height. Null when the card is not
 * on screen.
 */
function overCard(sheet: HTMLElement, id: string): Keyframe | null {
  const card = document.querySelector(`.app__main .card[data-task-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  if (!card?.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const box = sheet.getBoundingClientRect();
  const scale = card.width / box.width;
  return {
    transform: `translate(${card.left - box.left}px, ${card.top - box.top}px) scale(${scale})`,
    clipPath: `inset(0 0 ${Math.max(0, box.height - card.height / scale)}px 0 round ${8 / scale}px)`,
  };
}

const OPEN: Keyframe = { transform: 'none', clipPath: 'inset(0 0 0 0 round 12px)' };

/** Grows a textarea to its content. */
function autosize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

/**
 * The task, opened: a large version of its card that grows out of it. Every
 * part is the control for that part (course and status pills, title,
 * description, subtasks, the deadline footer), and every edit saves at once.
 */
export default function TaskSheet({ task, courses, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const closing = useRef(false);

  const course = courses.find((c) => c.id === task.courseId);
  const patch = (fields: Partial<Task>) => onSave({ ...task, ...fields });

  useLayoutEffect(() => {
    const sheet = sheetRef.current!;
    sheet.focus();
    const from = overCard(sheet, task.id);
    if (from) sheet.animate([from, OPEN], MOTION);
    backdropRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], MOTION);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shrinks back into the card, wherever it is now (a status change may have moved it).
  const close = () => {
    const sheet = sheetRef.current;
    if (closing.current || !sheet) return;
    closing.current = true;
    const to = overCard(sheet, task.id);
    if (!to) return onClose();
    backdropRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { ...MOTION, fill: 'forwards' });
    sheet.animate([OPEN, to], { ...MOTION, fill: 'forwards' }).finished.then(onClose);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // Esc while editing a field only leaves it, so the card can be looked at; the next Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.matches('.sheet input, .sheet textarea')) {
        active.blur();
        sheetRef.current?.focus();
      } else closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useLayoutEffect(() => autosize(titleRef.current), [title]);
  useLayoutEffect(() => autosize(descRef.current), [task.description]);

  return (
    <div ref={backdropRef} className="modal__backdrop sheet__backdrop" onMouseDown={close}>
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={task.title}
        tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="sheet__top">
          <Select
            value={task.courseId}
            onChange={(courseId) => patch({ courseId })}
            options={[{ value: '', label: 'No course' }, ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color }))]}
            trigger={{
              className: 'sheet__pill sheet__course',
              style: { '--course-color': course?.color } as CSSProperties,
              'aria-label': 'Course',
              children: course?.name ?? '+ Course',
            }}
          />
          <Select
            value={task.status}
            onChange={(status) => patch({ status: status as Status })}
            options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s], color: STATUS_COLORS[s] }))}
            trigger={{
              className: 'sheet__pill',
              'aria-label': 'Status',
              children: (
                <>
                  <span className="select__dot" style={{ background: STATUS_COLORS[task.status] }} />
                  {STATUS_LABELS[task.status] ?? task.status}
                </>
              ),
            }}
          />
          <button type="button" className="sheet__icon sheet__icon--danger" onClick={onDelete} aria-label="Delete task" title="Delete task">
            <Icon name="trash" size={16} />
          </button>
          <button type="button" className="sheet__icon" onClick={close} aria-label="Close" title="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <textarea
          ref={titleRef}
          className="sheet__title"
          rows={1}
          value={title}
          aria-label="Title"
          onChange={(e) => {
            const value = e.target.value.replace(/\s*\n\s*/g, ' ');
            setTitle(value);
            // An empty title is never saved; leaving the field brings the last one back.
            if (value.trim()) patch({ title: value.trim() });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onBlur={() => setTitle(task.title)}
        />

        <textarea
          ref={descRef}
          className="sheet__desc"
          rows={1}
          value={task.description}
          aria-label="Description"
          placeholder="Add details (Markdown supported)"
          onChange={(e) => patch({ description: e.target.value })}
          onBlur={() => task.description !== task.description.trim() && patch({ description: task.description.trim() })}
        />

        <SubtaskList subtasks={task.subtasks ?? []} onChange={(list) => onSave(withSubtasks(task, list))} />

        <DatePicker
          value={task.deadline}
          onChange={(deadline) => patch({ deadline })}
          trigger={
            {
              className: 'sheet__deadline',
              'data-deadline': deadlineState(task.deadline, task.status),
              'aria-label': 'Deadline',
              children: (
                <>
                  <Icon name="calendar" size={14} />
                  {task.deadline ? formatDeadlineLong(task.deadline) : 'Add a deadline'}
                  {task.deadline && <span className="sheet__deadline-rel">{relativeDeadline(task.deadline)}</span>}
                </>
              ),
            } as ButtonHTMLAttributes<HTMLButtonElement>
          }
        />
      </div>
    </div>
  );
}
