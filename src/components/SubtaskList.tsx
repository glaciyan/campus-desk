import { useLayoutEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Subtask } from '../types';
import {
  addSubtasks,
  moveSubtask,
  newSubtask,
  parseSubtaskLine,
  removeSubtask,
  renameSubtask,
  toggleSubtask,
} from '../lib/subtasks';
import Icon from './Icons';

interface Props {
  subtasks: Subtask[];
  onChange: (next: Subtask[]) => void;
}

/**
 * The task dialog's checklist: open subtasks as small cards (drag to reorder),
 * an add row, then a Done section. Checking one off slides it down into Done.
 */
export default function SubtaskList({ subtasks, onChange }: Props) {
  const [draft, setDraft] = useState('');
  const rows = useRef(new Map<string, HTMLElement>());
  // Where every row was before a toggle; the layout effect animates from there.
  const before = useRef<Map<string, number> | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const open = subtasks.filter((s) => !s.done);
  const done = subtasks.filter((s) => s.done);
  const total = subtasks.length;
  const allDone = total > 0 && done.length === total;

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [id, el] of rows.current) {
      const top = from.get(id);
      if (top === undefined) continue;
      el.style.animation = 'none'; // a moved row remounts; slide, don't fade in
      const dy = top - el.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
        duration: 280,
        easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)',
      });
    }
  }, [subtasks]);

  const toggle = (id: string) => {
    before.current = new Map([...rows.current].map(([key, el]) => [key, el.getBoundingClientRect().top]));
    onChange(toggleSubtask(subtasks, id));
  };

  const register = (id: string) => (el: HTMLElement | null) => {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  };

  const add = (items: Subtask[]) => {
    if (items.length) onChange(addSubtasks(subtasks, items));
  };

  const onAddKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // not the dialog's Save
    const parsed = parseSubtaskLine(draft);
    if (parsed) add([newSubtask(parsed.title, parsed.done)]);
    setDraft('');
  };

  // Several pasted lines become several subtasks.
  const onAddPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!/\r?\n/.test(text.trim())) return;
    e.preventDefault();
    const items = text
      .split(/\r?\n/)
      .map(parseSubtaskLine)
      .filter((p) => p !== null)
      .map((p) => newSubtask(p.title, p.done));
    add(items);
    setDraft('');
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onChange(moveSubtask(subtasks, String(active.id), String(over.id)));
  };

  const rowProps = (item: Subtask) => ({
    item,
    register: register(item.id),
    onToggle: () => toggle(item.id),
    onRename: (title: string) => onChange(renameSubtask(subtasks, item.id, title)),
    onRemove: () => onChange(removeSubtask(subtasks, item.id)),
  });

  return (
    <section className="subtasks" aria-label="Subtasks">
      <div className="subtasks__head">
        <span>Subtasks</span>
        {total > 0 && (
          <>
            <SubtaskBar done={done.length} total={total} />
            <span className={`subtasks__count${allDone ? ' subtasks__count--all' : ''}`}>
              {done.length}/{total}
            </span>
          </>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={open.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {open.map((item) => (
            <SortableRow key={item.id} {...rowProps(item)} />
          ))}
        </SortableContext>
      </DndContext>

      <label className="subtasks__add">
        <Icon name="plus" size={14} />
        <span className="sr-only">Add a subtask</span>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onAddKey}
          onPaste={onAddPaste}
          onBlur={() => {
            const parsed = parseSubtaskLine(draft);
            if (parsed) add([newSubtask(parsed.title, parsed.done)]);
            setDraft('');
          }}
          placeholder="Add a subtask, Enter to add"
        />
      </label>

      {done.length > 0 && (
        <>
          <div className="subtasks__done-head">
            <span>Done · {done.length}</span>
          </div>
          {done.map((item) => (
            <Row key={item.id} {...rowProps(item)} />
          ))}
        </>
      )}
    </section>
  );
}

/** Thin progress bar, shared by the dialog head and the card. */
export function SubtaskBar({ done, total }: { done: number; total: number }) {
  return (
    <span className={`subtask-bar${done === total ? ' subtask-bar--all' : ''}`} aria-hidden="true">
      <span style={{ width: `${(done / total) * 100}%` }} />
    </span>
  );
}

interface RowProps {
  item: Subtask;
  register: (el: HTMLElement | null) => void;
  onToggle: () => void;
  onRename: (title: string) => void;
  onRemove: () => void;
  sortable?: ReturnType<typeof useSortable>;
}

function SortableRow(props: Omit<RowProps, 'sortable'>) {
  const sortable = useSortable({ id: props.item.id });
  return <Row {...props} sortable={sortable} />;
}

function Row({ item, register, onToggle, onRename, onRemove, sortable }: RowProps) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.title);

  const style: CSSProperties | undefined = sortable && {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
  };

  const commit = () => {
    setEditing(false);
    const title = text.trim();
    if (!title) onRemove();
    else if (title !== item.title) onRename(title);
  };

  const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.stopPropagation(); // revert, don't close the dialog
      setText(item.title);
      setEditing(false);
    }
  };

  return (
    <div
      ref={(el) => {
        register(el);
        sortable?.setNodeRef(el);
      }}
      style={style}
      className={`subtask${item.done ? ' subtask--done' : ''}${sortable?.isDragging ? ' subtask--dragging' : ''}`}
    >
      {sortable && (
        <button
          type="button"
          className="subtask__grip"
          aria-label={`Reorder “${item.title}”`}
          ref={sortable.setActivatorNodeRef}
          {...sortable.attributes}
          {...sortable.listeners}
        >
          <Icon name="grip" size={14} />
        </button>
      )}
      <button
        type="button"
        className="subtask__check"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.title}
        onClick={onToggle}
      >
        {item.done && <Icon name="check" size={11} />}
      </button>
      {editing ? (
        <input
          className="subtask__input"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onEditKey}
          onBlur={commit}
          aria-label="Subtask title"
        />
      ) : (
        <button
          type="button"
          className="subtask__title"
          onClick={() => {
            setText(item.title);
            setEditing(true);
          }}
          title="Rename"
        >
          {item.title}
        </button>
      )}
      <button type="button" className="subtask__remove" aria-label={`Delete “${item.title}”`} onClick={onRemove}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}
