import { lazy, Suspense, type ComponentType } from 'react';
import CoursePill from '../../components/CoursePill';
import Icon from '../../components/Icons';
import { t } from '../../i18n';
import { noteDay, noteLabel } from '../../lib/notes';
import type { Note } from '../../types';
import { findHits, rank } from '../match';
import type { Command, Param, SearchContext, SearchItem } from '../types';
import { makeParam, readSlots } from './slots';

/**
 * `[notes] [text]` (also notizen)
 *
 * Limits the bar to notes and searches their title and body, forgiving
 * mistakes (`match.ts`: the preview marks and the editor jumps to what it
 * found). With nothing typed, Enter opens the Notes view; recent notes are below.
 */

const PARAMS: Param[] = [makeParam('text', 'text', 'param.noteText', true)];

/** Every result with a body is a CodeMirror instance: keep the list short. */
const MAX_RESULTS = 6;

// CodeMirror comes with it, so it must not be in the main bundle. If its chunk can't load, the row stays text.
type Preview = ComponentType<{ body: string; query: string }>;
const NotePreview = lazy((): Promise<{ default: Preview }> =>
  import('../../components/notes/NotePreview').catch(() => ({ default: () => null }))
);

/** `text` with every match marked, as in the preview. */
function marked(text: string, query: string) {
  let from = 0;
  const parts = findHits(text, query).map((hit) => {
    const before = text.slice(from, hit.from);
    from = hit.to;
    return (
      <span key={hit.from}>
        {before}
        <mark className="note-preview__mark">{text.slice(hit.from, hit.to)}</mark>
      </span>
    );
  });
  return (
    <>
      {parts}
      {text.slice(from)}
    </>
  );
}

function row(ctx: SearchContext, note: Note, query: string): SearchItem {
  const course = ctx.courseById.get(note.courseId);
  const matches = findHits(note.body, query).length;
  const label = noteLabel(note);
  // An untitled note's date label is never searched, so nothing in it is marked.
  const title = query && note.title.trim() ? marked(label, query) : label;
  return {
    key: note.id,
    score: 1,
    icon: <Icon name="note" size={15} />,
    title: label,
    subtitle: t('src.noteSub', { day: noteDay(note.updatedAt) }),
    preview: query ? (
      <span className="finder__note">
        <span className="finder__note-head">
          <span className="finder__title">{title}</span>
          {matches > 1 && <span className="finder__sub">{t('count.matches', { count: matches })}</span>}
        </span>
        {note.body.trim() && (
          <Suspense fallback={<span className="note-preview" />}>
            <NotePreview body={note.body} query={query} />
          </Suspense>
        )}
      </span>
    ) : undefined,
    meta: course && (
      <CoursePill color={course.color} className="finder__course">
        {course.name}
      </CoursePill>
    ),
    chip: t('chip.open'),
    onSelect: () => (matches > 0 ? ctx.actions.openNote(note.id, query) : ctx.actions.openNote(note.id)),
  };
}

/** A title hit counts double. */
export const noteFields = (note: Note) => [
  { text: note.title, weight: 2 },
  { text: note.body, weight: 1 },
];

const byEdited = (a: Note, b: Note) => b.updatedAt - a.updatedAt;

export const notesCommand: Command = {
  id: 'notes',
  aliases: ['notes', 'notizen'],
  get title() {
    return t('cmd.notes.title');
  },
  get usage() {
    return t('cmd.notes.usage');
  },
  icon: 'note',
  params: PARAMS,
  runsBare: true,
  run(ctx, at) {
    const { pills, input } = readSlots(ctx.tokens, at, PARAMS);
    const query = (input?.text ?? pills.text?.label ?? '').replace(/ /g, ' ').trim();
    if (!query) {
      const open: SearchItem = {
        key: 'open',
        score: 1,
        icon: <Icon name="note" size={15} />,
        title: t('app.showView', { view: t('view.notes') }),
        subtitle: t('app.switchView'),
        chip: t('chip.open'),
        onSelect: () => ctx.actions.setView('notes'),
      };
      const recent = [...ctx.notes].sort(byEdited).slice(0, MAX_RESULTS);
      return {
        groups: [
          { id: 'run', title: t('view.notes'), items: [open] },
          { id: 'recent', title: t('cmd.notes.recent'), items: recent.map((note) => row(ctx, note, '')) },
        ],
        hint: [],
      };
    }
    const found = rank(ctx.notes, noteFields, query, byEdited).slice(0, MAX_RESULTS);
    const none: SearchItem = {
      key: 'none',
      score: 0,
      icon: <Icon name="note" size={15} />,
      title: t('cmd.notes.none', { query }),
      disabled: true,
    };
    return { groups: [{ id: 'found', title: t('view.notes'), items: found.length ? found.map((note) => row(ctx, note, query)) : [none] }], hint: [] };
  },
};
