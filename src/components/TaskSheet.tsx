import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties } from 'react';
import { STATUSES, STATUS_COLORS, STATUS_LABELS, type Course, type Status, type Subtask, type Task } from '../types';
import { deadlineState, formatDeadlineLong, relativeDeadline } from '../lib/dates';
import DatePicker from './DatePicker';
import Icon from './Icons';
import Markdown from './Markdown';
import Select from './Select';
import SubtaskList from './SubtaskList';

interface Props {
  task: Task;
  courses: Course[];
  /** Every edit saves at once; there is no Save or Cancel. */
  onPatch: (patch: Partial<Task>) => void;
  onSubtasks: (subtasks: Subtask[]) => void;
  /** Undoable (Workspace's deleteTask). */
  onDelete: () => void;
  onClose: () => void;
}

const GROW_MS = 320;
const SHRINK_MS = 240;

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The task's card on the board or calendar, if it is on screen. */
function cardOf(id: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`.app__main .card[data-task-id="${CSS.escape(id)}"]`);
  return el && el.getClientRects().length ? el : null;
}

/** The transform that lays `box` (positioned at `to`) over `from`; the sheet's origin is its top left. */
function over(from: DOMRect, to: DOMRect): string {
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

/** Grows a textarea to its content, so the sheet reads like the card. */
function autosize(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

/**
 * The task, opened: a large version of its card where every part is the
 * control for that part. The course pill and status open pickers, the title
 * and description edit in place, the deadline footer opens the date picker.
 * New tasks come from the search bar (`task`), so this only edits.
 */
export default function TaskSheet({ task, courses, onPatch, onSubtasks, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [editingDesc, setEditingDesc] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  // The card hidden while the sheet stands in for it.
  const hidden = useRef<HTMLElement | null>(null);
  const closing = useRef(false);

  const course = courses.find((c) => c.id === task.courseId);
  const state = deadlineState(task.deadline, task.status);

  const hide = (card: HTMLElement | null) => {
    if (hidden.current && hidden.current !== card) hidden.current.style.visibility = '';
    hidden.current = card;
    if (card) card.style.visibility = 'hidden';
  };

  // Opening: the sheet grows out of the card (its content fades in as it lands).
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.focus();
    const card = cardOf(task.id);
    backdropRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: GROW_MS * 0.7 });
    if (!card || reducedMotion()) {
      sheet.classList.add('sheet--pop');
      return;
    }
    const transform = over(card.getBoundingClientRect(), sheet.getBoundingClientRect());
    hide(card);
    sheet.animate([{ transform }, { transform: 'none' }], { duration: GROW_MS, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    for (const child of Array.from(sheet.children)) {
      child.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: GROW_MS, easing: 'ease-out' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // However it ends (closed, or the task deleted under it), the card shows again.
  useEffect(() => () => hide(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing: back into the card, wherever it is now (a status change may have moved it).
  const close = () => {
    const sheet = sheetRef.current;
    if (closing.current || !sheet) return;
    closing.current = true;
    const card = cardOf(task.id) ?? hidden.current;
    if (!card || reducedMotion()) {
      hide(null);
      onClose();
      return;
    }
    hide(card);
    const transform = over(card.getBoundingClientRect(), sheet.getBoundingClientRect());
    for (const child of Array.from(sheet.children)) {
      child.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SHRINK_MS * 0.5, fill: 'forwards' });
    }
    backdropRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SHRINK_MS, fill: 'forwards' });
    sheet
      .animate([{ transform: 'none' }, { transform }], { duration: SHRINK_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
      .finished.then(() => {
        hide(null);
        onClose();
      });
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  // Esc while editing (title, description, a subtask box) only leaves the field,
  // so the card can be looked at; the next Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const sheet = sheetRef.current;
      const active = document.activeElement as HTMLElement | null;
      if (sheet && active && active !== sheet && sheet.contains(active) && active.matches('input, textarea')) {
        active.blur();
        sheet.focus();
        return;
      }
      closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useLayoutEffect(() => autosize(titleRef.current), [title]);
  useLayoutEffect(() => autosize(descRef.current), [description, editingDesc]);

  const changeTitle = (value: string) => {
    const clean = value.replace(/\s*\n\s*/g, ' ');
    setTitle(clean);
    // An empty title is never saved; leaving the field restores the last one.
    if (clean.trim()) onPatch({ title: clean.trim() });
  };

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
            onChange={(courseId) => onPatch({ courseId })}
            options={[
              { value: '', label: 'No course' },
              ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color })),
            ]}
            trigger={{
              className: `sheet__course${course ? '' : ' sheet__course--empty'}`,
              style: course ? ({ '--course-color': course.color } as CSSProperties) : undefined,
              'aria-label': 'Course',
              children: course ? course.name : '+ Course',
            }}
          />
          <Select
            value={task.status}
            onChange={(status) => onPatch({ status: status as Status })}
            options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s], color: STATUS_COLORS[s] }))}
            trigger={{
              className: 'sheet__status',
              'aria-label': 'Status',
              children: (
                <>
                  <span className="sheet__status-dot" style={{ background: STATUS_COLORS[task.status] }} />
                  {STATUS_LABELS[task.status] ?? task.status}
                </>
              ),
            }}
          />
          <span className="sheet__spacer" />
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
          placeholder="Title"
          onChange={(e) => changeTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onBlur={() => setTitle(task.title)}
        />

        {editingDesc ? (
          <textarea
            ref={descRef}
            className="sheet__desc-input"
            autoFocus
            rows={2}
            value={description}
            aria-label="Description"
            placeholder="Details (Markdown supported)"
            onChange={(e) => {
              setDescription(e.target.value);
              onPatch({ description: e.target.value.trim() });
            }}
            onBlur={() => setEditingDesc(false)}
          />
        ) : description.trim() ? (
          <div
            className="sheet__desc"
            role="button"
            tabIndex={0}
            aria-label="Edit description"
            onClick={() => setEditingDesc(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setEditingDesc(true);
              }
            }}
          >
            <Markdown text={description.trim()} />
          </div>
        ) : (
          <button type="button" className="sheet__add" onClick={() => setEditingDesc(true)}>
            + Details
          </button>
        )}

        <SubtaskList subtasks={task.subtasks ?? []} onChange={onSubtasks} />

        <DatePicker
          value={task.deadline}
          onChange={(deadline) => onPatch({ deadline })}
          trigger={{
            className: `sheet__deadline${task.deadline ? '' : ' sheet__deadline--empty'}`,
            'data-deadline': state,
            'aria-label': 'Deadline',
            children: task.deadline ? (
              <>
                <Icon name="calendar" size={14} />
                {formatDeadlineLong(task.deadline)}
                <span className="sheet__deadline-rel">{relativeDeadline(task.deadline)}</span>
              </>
            ) : (
              <>
                <Icon name="calendar" size={14} />
                Add a deadline
              </>
            ),
          } as ButtonHTMLAttributes<HTMLButtonElement>}
        />
      </div>
    </div>
  );
}
