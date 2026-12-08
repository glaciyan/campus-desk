import { useEffect, useMemo, useRef, useState } from 'react';
import { t, useLang } from '../../i18n';
import { isUntitled, noteDay, noteLabel, untitledLabel } from '../../lib/notes';
import { requestFlush } from '../../lib/saveBeat';
import { cx } from '../../lib/cx';
import { storageGet, storageSet } from '../../lib/storage';
import type { Course, Note, NotePatch } from '../../types';
import Dot from '../Dot';
import HoldButton from '../HoldButton';
import Icon from '../Icons';
import IconButton from '../IconButton';
import Select from '../Select';
import NoteEditor, { type NoteEditorHandle, type NoteFind, type OpenNote } from './NoteEditor';

/**
 * How the list is laid out: grouped by course (semester order) with the newest
 * created or edited first, grouped with the course of the latest edit on top,
 * or one list by last edit with a course dot per row.
 */
type Sort = 'created' | 'edited' | 'recent' | 'flat';
/** No label: the one group of the 'flat' list. */
type Group = { key: string; label?: string; color?: string; notes: Note[] };

const SORTS: Sort[] = ['created', 'edited', 'recent', 'flat'];
const SORT_KEY = 'study-kanban.notesSort';
const MINUTE = 60_000;

const readSort = (): Sort => SORTS.find((s) => s === storageGet(SORT_KEY)) ?? 'created';

/** Each course with notes in semester order, then General; 'recent' puts the group with the newest `time` first, 'flat' makes one group. */
function groupNotes(notes: Note[], courses: Course[], sort: Sort, time: (note: Note) => number): Group[] {
  const live = notes.filter((n) => !n.trashedAt).sort((a, b) => time(b) - time(a));
  if (sort === 'flat') return live.length ? [{ key: 'all', notes: live }] : [];
  const known = new Set(courses.map((c) => c.id));
  const groups = [
    ...courses.map((c) => ({ key: c.id, label: c.name, color: c.color, notes: live.filter((n) => n.courseId === c.id) })),
    { key: 'general', label: t('notes.general'), notes: live.filter((n) => !known.has(n.courseId)) },
  ].filter((g) => g.notes.length > 0);
  // Stable: groups whose newest note ties keep semester order.
  if (sort === 'recent') groups.sort((a, b) => time(b.notes[0]) - time(a.notes[0]));
  return groups;
}

/** "5 min", "3 h", "12 d"; null within the last minute. */
function elapsed(time: number): string | null {
  const minutes = Math.round((Date.now() - time) / MINUTE);
  if (minutes < 1) return null;
  if (minutes < 60) return t('notes.minutes', { count: minutes });
  if (minutes < 24 * 60) return t('notes.hours', { count: Math.round(minutes / 60) });
  return t('notes.days', { count: Math.round(minutes / (24 * 60)) });
}

/** The 'flat' list's mark of a note's course: its color, gray for General; named on hover. */
function CourseDot({ course }: { course?: Course }) {
  return (
    <span className="note-row__dot" title={course?.name ?? t('notes.general')}>
      <Dot size="sm" color={course?.color} />
    </span>
  );
}

function edited(time: number): string {
  const ago = elapsed(time);
  return ago === null ? t('notes.editedNow') : t('notes.edited', { time: ago });
}

interface Props {
  /** The active semester's notes, the Trash included. */
  notes: Note[];
  courses: Course[];
  /** The note on the right, or null. */
  open: OpenNote | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onChange: (id: string, patch: NotePatch) => void;
  onTrash: (note: Note) => void;
  onRestore: (id: string) => void;
  /** For good. */
  onDelete: (ids: string[]) => void;
}

/** The active semester's notes: the grouped list, and the open note beside it. */
export default function NotesView({ notes, courses, open, onOpen, onNew, onChange, onTrash, onRestore, onDelete }: Props) {
  const lang = useLang();
  const [sort, setSort] = useState<Sort>(readSort);
  const [trashOpen, setTrashOpen] = useState(false);
  const [find, setFind] = useState<NoteFind | null>(null);
  const editor = useRef<NoteEditorHandle>(null);

  // The open note keeps the place it had when it was opened, so typing in it
  // doesn't move its row (or its group) under the pointer; leaving it re-sorts.
  const held = useRef<{ id: string; updatedAt: number } | null>(null);
  if (open?.id !== held.current?.id) {
    const opened = open && notes.find((n) => n.id === open.id);
    held.current = opened ? { id: opened.id, updatedAt: opened.updatedAt } : null;
  }
  const heldId = held.current?.id;
  const heldAt = held.current?.updatedAt;

  const groups = useMemo(() => {
    const time = (n: Note) => (sort === 'created' ? n.createdAt : n.id === heldId && heldAt !== undefined ? heldAt : n.updatedAt);
    return groupNotes(notes, courses, sort, time);
  }, [notes, courses, sort, heldId, heldAt, lang]);
  const courseById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const trash = useMemo(() => notes.filter((n) => n.trashedAt).sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)), [notes]);
  const note = open && notes.find((n) => n.id === open.id && !n.trashedAt);

  // The "5 min" labels move on.
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const changeSort = (value: string) => {
    setSort(value as Sort);
    storageSet(SORT_KEY, value);
  };

  return (
    <div className="notes">
      <aside className="notes__list">
        <div className="notes__head">
          <Select
            compact
            value={sort}
            onChange={changeSort}
            options={[
              { value: 'created', label: t('notes.sortCreated') },
              { value: 'edited', label: t('notes.sortEdited') },
              { value: 'recent', label: t('notes.sortRecent') },
              { value: 'flat', label: t('notes.sortFlat') },
            ]}
          />
          <IconButton icon="plus" label={t('notes.new')} look="box" onClick={onNew} />
        </div>

        <div className="notes__groups">
          {groups.map((g) => (
            <section key={g.key} className="notes__group">
              {g.label !== undefined && (
                <p className="notes__group-label">
                  {g.color && <Dot color={g.color} />}
                  <span className="truncate">{g.label}</span>
                </p>
              )}
              {g.notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  aria-current={n === note || undefined}
                  className={cx('note-row', n === note && 'note-row--active', isUntitled(n) && 'note-row--untitled')}
                  onClick={() => onOpen(n.id)}
                >
                  <span className="note-row__name">
                    {sort === 'flat' && <CourseDot course={courseById.get(n.courseId)} />}
                    <span className="note-row__title truncate">{noteLabel(n)}</span>
                  </span>
                  <span className="note-row__meta">{elapsed(sort === 'created' ? n.createdAt : n.updatedAt) ?? t('notes.now')}</span>
                </button>
              ))}
            </section>
          ))}

          {trash.length > 0 && (
            <section className={cx('notes__group notes__trash', trashOpen && 'notes__trash--open')}>
              <div className="notes__trash-head">
                <button
                  type="button"
                  className="notes__group-label notes__trash-toggle"
                  aria-expanded={trashOpen}
                  onClick={() => setTrashOpen((o) => !o)}
                >
                  <Icon name="chevron-right" size={12} />
                  <span>{t('notes.trash')}</span>
                  <span className="notes__count">{trash.length}</span>
                </button>
                {trashOpen && (
                  <HoldButton
                    icon="trash"
                    tone="danger"
                    className="notes__hold"
                    label={t('notes.emptyTrash')}
                    holdingText={t('sheet.deleting')}
                    onConfirm={() => onDelete(trash.map((n) => n.id))}
                  />
                )}
              </div>
              <div className="notes__trash-body" inert={!trashOpen}>
                <div>
                  {trash.map((n) => (
                    <div key={n.id} className="note-row note-row--trashed">
                      <span className="note-row__title truncate">{noteLabel(n)}</span>
                      <span className="note-row__actions">
                        <button type="button" className="note-row__action" onClick={() => onRestore(n.id)}>
                          {t('notes.restore')}
                        </button>
                        <HoldButton
                          icon="trash"
                          tone="danger"
                          className="notes__hold"
                          label={t('notes.delete')}
                          holdingText={t('sheet.deleting')}
                          onConfirm={() => onDelete([n.id])}
                        />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>
      </aside>

      <section className="notes__pane">
        {open && note ? (
          <article className="note" key={note.id}>
            <header className="note__head">
              <input
                className="note__title"
                aria-label={t('notes.titleLabel')}
                placeholder={untitledLabel(note)}
                value={note.title}
                onChange={(e) => onChange(note.id, { title: e.target.value })}
                onBlur={requestFlush}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Escape') e.currentTarget.blur();
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  editor.current?.focus();
                }}
              />
              <IconButton icon="trash" label={t('notes.moveToTrash')} onClick={() => onTrash(note)} />
            </header>
            <div className="note__meta">
              <Select
                compact
                value={courses.some((c) => c.id === note.courseId) ? note.courseId : ''}
                onChange={(courseId) => courseId !== note.courseId && onChange(note.id, { courseId })}
                options={[{ value: '', label: t('sheet.noCourse') }, ...courses.map((c) => ({ value: c.id, label: c.name, color: c.color }))]}
              />
              <span>{t('notes.created', { day: noteDay(note.createdAt) })}</span>
              <span aria-hidden="true">·</span>
              <span>{edited(note.updatedAt)}</span>
            </div>
            {find && find.count > 1 && (
              <div className="note__find-bar">
                <button
                  type="button"
                  className="note__find"
                  title={t('notes.findHint')}
                  aria-label={t('notes.findHint')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.current?.nextMatch()}
                >
                  {find.at === null ? t('count.matches', { count: find.count }) : t('notes.findAt', { at: find.at, total: find.count })}
                  <kbd>{t('notes.findKey')}</kbd>
                </button>
              </div>
            )}
            <NoteEditor key={lang} ref={editor} body={note.body} request={open} onFind={setFind} onChange={(body) => onChange(note.id, { body })} />
          </article>
        ) : (
          <div className="notes__blank">
            <Icon name="note" size={28} />
            <p>{t('notes.pick')}</p>
            <button type="button" className="notes__new" onClick={onNew}>
              <Icon name="plus" size={14} /> {t('notes.new')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
