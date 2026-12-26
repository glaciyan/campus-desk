import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { t, useLang } from '../../i18n';
import { isEmptyNote, isUntitled, noteDay, noteLabel, untitledLabel } from '../../lib/notes';
import { requestFlush } from '../../lib/saveBeat';
import { cx } from '../../lib/cx';
import { storageGet, storageGetJson, storageSet, storageSetJson } from '../../lib/storage';
import type { Course, Note, NotePatch } from '../../types';
import Dot from '../Dot';
import HoldButton from '../HoldButton';
import Icon from '../Icons';
import IconButton from '../IconButton';
import Select from '../Select';
import NoteEditor, { type NoteEditorHandle, type NoteFind, type OpenNote } from './NoteEditor';

/** Newest first, by `createdAt` or `updatedAt`. */
type Sort = 'created' | 'edited';
/**
 * Course groups in semester order, course groups with the newest note (by
 * the sort) on top, or one list with a course dot per row.
 */
type Grouping = 'course' | 'recent' | 'none';
/** No label: the one group of the 'none' list. */
type Group = { key: string; label?: string; color?: string; notes: Note[] };

const SORT_KEY = 'study-kanban.notesSort';
const GROUPING_KEY = 'study-kanban.notesGrouping';
/** Keys of the course groups (course ids, 'general') folded shut in the grouped views. */
const COLLAPSED_KEY = 'study-kanban.notesCollapsed';
const MINUTE = 60_000;

/** The stored value if it is one of `values`, else the first. */
function readChoice<T extends string>(key: string, values: readonly T[]): T {
  const stored = storageGet(key);
  return values.find((v) => v === stored) ?? values[0];
}

/** Each course with notes, then General; sorted newest `time` first within. */
function groupNotes(notes: Note[], courses: Course[], grouping: Grouping, time: (note: Note) => number): Group[] {
  const live = notes.filter((n) => !n.trashedAt).sort((a, b) => time(b) - time(a));
  if (grouping === 'none') return live.length ? [{ key: 'all', notes: live }] : [];
  const known = new Set(courses.map((c) => c.id));
  const groups = [
    ...courses.map((c) => ({ key: c.id, label: c.name, color: c.color, notes: live.filter((n) => n.courseId === c.id) })),
    { key: 'general', label: t('notes.general'), notes: live.filter((n) => !known.has(n.courseId)) },
  ].filter((g) => g.notes.length > 0);
  // Stable: groups whose newest note ties keep semester order.
  if (grouping === 'recent') groups.sort((a, b) => time(b.notes[0]) - time(a.notes[0]));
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

/** The ungrouped list's mark of a note's course: its color, gray for General; named by `CourseName` on hover. */
function CourseDot({ course }: { course?: Course }) {
  return (
    <span className="note-row__dot" aria-hidden="true">
      <Dot size="sm" color={course?.color} />
    </span>
  );
}

/** The ungrouped list's course name, in muted text after the title; shown while the row is hovered or focused (read by screen readers always). */
function CourseName({ course }: { course?: Course }) {
  return <span className="note-row__course">{course?.name ?? t('notes.general')}</span>;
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
  /** Marks or unmarks a relevant note. */
  onRelevant: (id: string, on: boolean) => void;
  /** For good. */
  onDelete: (ids: string[]) => void;
  /** Phone only, where the open note covers the list: the way back to it. */
  onBack?: () => void;
}

/**
 * Rows and group headers glide to their new place when the list re-sorts
 * (an edit with Last edited, or another sort or grouping), instead of jumping.
 * Their old places are read from the page while rendering the new order, which
 * is before React moves anything; the layout effect then slides each one from
 * there (FLIP).
 */
function useReorderMotion(list: RefObject<HTMLElement | null>, order: string) {
  const last = useRef(order);
  const before = useRef<Map<string, DOMRect> | null>(null);
  if (order !== last.current && list.current) {
    last.current = order;
    before.current = new Map([...list.current.querySelectorAll<HTMLElement>('[data-flip]')].map((el) => [el.dataset.flip!, el.getBoundingClientRect()]));
  }
  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (!from || !list.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const el of list.current.querySelectorAll<HTMLElement>('[data-flip]')) {
      const old = from.get(el.dataset.flip!);
      const now = el.getBoundingClientRect();
      if (!old?.height || !now.height) continue;
      // Moving a row in the page restarts its entrance animation: it was already shown, so it only slides.
      el.style.animation = 'none';
      const dy = old.top - now.top;
      if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    }
  }, [order]);
}

/** The active semester's notes: the grouped list, and the open note beside it. */
export default function NotesView({ notes, courses, open, onOpen, onNew, onChange, onTrash, onRestore, onRelevant, onDelete, onBack }: Props) {
  const lang = useLang();
  const [sort, setSort] = useState<Sort>(() => readChoice(SORT_KEY, ['created', 'edited']));
  const [grouping, setGrouping] = useState<Grouping>(() => readChoice(GROUPING_KEY, ['course', 'recent', 'none']));
  const [trashOpen, setTrashOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const stored = storageGetJson<unknown>(COLLAPSED_KEY);
    return new Set(Array.isArray(stored) ? stored.filter((k): k is string => typeof k === 'string') : []);
  });
  const saveCollapsed = (change: (next: Set<string>) => void) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      change(next);
      storageSetJson(COLLAPSED_KEY, [...next]);
      return next;
    });
  };
  // Groups opened or shut by hand this visit: their rows just appear, without the entrance animation.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const markToggled = (keys: string[]) => setToggled((prev) => new Set([...prev, ...keys]));
  const toggleGroup = (key: string) => {
    markToggled([key]);
    saveCollapsed((next) => next.delete(key) || next.add(key));
  };
  const [find, setFind] = useState<NoteFind | null>(null);
  const editor = useRef<NoteEditorHandle>(null);

  const groups = useMemo(() => {
    const time = (n: Note) => (sort === 'created' ? n.createdAt : n.updatedAt);
    return groupNotes(notes, courses, grouping, time);
  }, [notes, courses, sort, grouping, lang]);
  const listRef = useRef<HTMLDivElement>(null);
  useReorderMotion(listRef, groups.map((g) => `${g.key}:${g.notes.map((n) => n.id).join(',')}`).join('|'));
  // Collapse all, or expand all once every group shown is shut (keys of groups not shown stay as they are).
  const groupKeys = groups.filter((g) => g.label !== undefined).map((g) => g.key);
  const allShut = groupKeys.length > 0 && groupKeys.every((k) => collapsed.has(k));
  const toggleAll = () => {
    markToggled(groupKeys);
    saveCollapsed((next) => groupKeys.forEach((k) => (allShut ? next.delete(k) : next.add(k))));
  };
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
  const changeGrouping = (value: string) => {
    setGrouping(value as Grouping);
    storageSet(GROUPING_KEY, value);
  };

  return (
    <div className="notes">
      <aside className="notes__list">
        <div className="notes__head">
          <div className="notes__order">
            <Select
              compact
              value={grouping}
              onChange={changeGrouping}
              options={[
                { value: 'course', label: t('notes.groupCourse') },
                { value: 'recent', label: t('notes.groupRecent') },
                { value: 'none', label: t('notes.groupNone') },
              ]}
            />
            <Select
              compact
              value={sort}
              onChange={changeSort}
              options={[
                { value: 'created', label: t('notes.sortCreated') },
                { value: 'edited', label: t('notes.sortEdited') },
              ]}
            />
          </div>
          <div className="notes__actions">
            {groupKeys.length > 0 && (
              <IconButton
                icon={allShut ? 'chevrons-up-down' : 'chevrons-down-up'}
                label={allShut ? t('notes.expandAll') : t('notes.collapseAll')}
                className="notes__fold-all"
                onClick={toggleAll}
              />
            )}
            <IconButton icon="plus" label={t('notes.new')} look="box" onClick={onNew} />
          </div>
        </div>

        <div className="notes__groups" ref={listRef}>
          {groups.map((g) => {
            const shut = g.label !== undefined && collapsed.has(g.key);
            const rows = g.notes.map((n) => (
              <button
                key={n.id}
                type="button"
                data-flip={`note:${n.id}`}
                aria-current={n === note || undefined}
                className={cx('note-row', n === note && 'note-row--active', isUntitled(n) && 'note-row--untitled')}
                onClick={() => onOpen(n.id)}
              >
                <span className="note-row__name">
                  {grouping === 'none' && <CourseDot course={courseById.get(n.courseId)} />}
                  <span className="note-row__title truncate">{noteLabel(n)}</span>
                  {grouping === 'none' && <CourseName course={courseById.get(n.courseId)} />}
                </span>
                <span className="note-row__meta">
                  {n.relevant && (
                    <span className="note-row__relevant" role="img" aria-label={t('notes.relevant')} title={t('notes.relevant')}>
                      !
                    </span>
                  )}
                  {elapsed(sort === 'created' ? n.createdAt : n.updatedAt) ?? t('notes.now')}
                </span>
              </button>
            ));
            return (
              <section key={g.key} className={cx('notes__group', shut && 'notes__group--shut', toggled.has(g.key) && 'notes__group--toggled')}>
                {g.label === undefined ? (
                  rows
                ) : (
                  <>
                    <button
                      type="button"
                      className="notes__group-label notes__group-toggle"
                      data-flip={`group:${g.key}`}
                      aria-expanded={!shut}
                      onClick={() => toggleGroup(g.key)}
                    >
                      <Icon name="chevron-right" size={12} />
                      {g.color && <Dot color={g.color} />}
                      <span className="truncate">{g.label}</span>
                      {shut && <span className="notes__count">{g.notes.length}</span>}
                    </button>
                    <div className="notes__group-body">{rows}</div>
                  </>
                )}
              </section>
            );
          })}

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
                    hintText={t('sheet.holdToDelete')}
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
                          hintText={t('sheet.holdToDelete')}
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
              {onBack && <IconButton icon="chevron-left" size={22} label={t('notes.back')} className="note__back" onClick={onBack} />}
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
              {/* A text "!", not an icon: the SVG's dot (a zero-length stroke) vanished on some devices. */}
              <button
                type="button"
                aria-label={t('notes.markRelevant')}
                title={t('notes.markRelevant')}
                aria-pressed={!!note.relevant}
                className={cx('ghost-btn note__relevant', note.relevant && 'note__relevant--on')}
                onClick={() => onRelevant(note.id, !note.relevant)}
              >
                <span aria-hidden="true">!</span>
              </button>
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
            <NoteEditor key={lang} ref={editor} body={note.body} request={open} quiet={!!onBack && !isEmptyNote(note)} onFind={setFind} onChange={(body) => onChange(note.id, { body })} />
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
