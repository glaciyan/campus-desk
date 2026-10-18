import { useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import type { Subtask } from '../types';
import { addSubtask, toggleSubtask } from '../lib/subtasks';
import Icon from './Icons';
import IconButton from './IconButton';

interface Props {
  subtasks: Subtask[];
  onChange: (next: Subtask[]) => void;
}

/** The progress of a checklist: a thin bar that turns green when everything is done. */
export function SubtaskBar({ done, total }: { done: number; total: number }) {
  return (
    <span className="subtask-bar" data-all={done === total}>
      <span style={{ width: `${(done / total) * 100}%` }} />
    </span>
  );
}

/**
 * The task sheet's checklist: open subtasks as small cards, an add row, then
 * a Done section. Checking one off slides it down into Done.
 */
export default function SubtaskList({ subtasks, onChange }: Props) {
  const [draft, setDraft] = useState('');
  const rows = useRef(new Map<string, HTMLElement>());
  // Where every row was before a toggle; the layout effect slides them from there.
  const before = useRef<Map<string, number> | null>(null);

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [id, el] of rows.current) {
      const dy = (from.get(id) ?? el.offsetTop) - el.offsetTop;
      if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)' });
    }
  }, [subtasks]);

  const toggle = (id: string) => {
    before.current = new Map([...rows.current].map(([key, el]) => [key, el.offsetTop]));
    onChange(toggleSubtask(subtasks, id));
  };

  const add = () => {
    if (draft.trim()) onChange(addSubtask(subtasks, draft.trim()));
    setDraft('');
  };

  const open = subtasks.filter((s) => !s.done);
  const done = subtasks.filter((s) => s.done);
  const row = (item: Subtask) => (
    <Row
      key={item.id}
      item={item}
      register={(el) => (el ? rows.current.set(item.id, el) : rows.current.delete(item.id))}
      onToggle={() => toggle(item.id)}
      onRename={(title) => onChange(subtasks.map((s) => (s.id === item.id ? { ...s, title } : s)))}
      onRemove={() => onChange(subtasks.filter((s) => s.id !== item.id))}
    />
  );

  return (
    <section className="subtasks" aria-label={t('subtasks.title')}>
      {subtasks.length > 0 && (
        <div className="subtasks__head">
          {t('subtasks.title')}
          <SubtaskBar done={done.length} total={subtasks.length} />
          {done.length}/{subtasks.length}
        </div>
      )}
      {open.map(row)}
      <label className="subtasks__add">
        <Icon name="plus" size={14} />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add();
          }}
          onBlur={add}
          placeholder={t('subtasks.add')}
          aria-label={t('subtasks.add')}
        />
      </label>
      {done.length > 0 && <div className="subtasks__done-head">{t('subtasks.done', { count: done.length })}</div>}
      {done.map(row)}
    </section>
  );
}

interface RowProps {
  item: Subtask;
  register: (el: HTMLElement | null) => void;
  onToggle: () => void;
  onRename: (title: string) => void;
  onRemove: () => void;
}

function Row({ item, register, onToggle, onRename, onRemove }: RowProps) {
  const [text, setText] = useState(item.title);

  // Leaving the title saves it; an emptied title deletes the subtask.
  const commit = () => {
    const title = text.trim();
    if (!title) onRemove();
    else if (title !== item.title) onRename(title);
  };

  return (
    <div ref={register} className={`subtask${item.done ? ' subtask--done' : ''}`}>
      <button type="button" className="subtask__check" role="checkbox" aria-checked={item.done} aria-label={item.title} onClick={onToggle}>
        {item.done && <Icon name="check" size={11} />}
      </button>
      <input
        className="subtask__title"
        value={text}
        aria-label={t('subtasks.one')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={commit}
      />
      <IconButton className="subtask__remove" icon="x" label={t('subtasks.delete', { title: item.title })} size={14} onClick={onRemove} />
    </div>
  );
}
