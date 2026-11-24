import { locale, t } from '../i18n';
import { uid } from '../seed';
import type { Note } from '../types';

/** A new empty note; every place that creates notes goes through here. */
export function createNote(fields: Partial<Note> & Pick<Note, 'semesterId'>): Note {
  const now = Date.now();
  return { id: uid('n'), courseId: '', title: '', body: '', createdAt: now, updatedAt: now, ...fields };
}

export const isUntitled = (note: Note) => note.title.trim() === '';

/** Nothing written yet: discarded when the user leaves it. */
export const isEmptyNote = (note: Note) => isUntitled(note) && note.body.trim() === '';

/** "24 Nov" */
export const noteDay = (time: number) => new Date(time).toLocaleDateString(locale(true), { day: 'numeric', month: 'short' });

/** What an untitled note is called: "Note · 24 Nov". */
export const untitledLabel = (note: Note) => t('notes.untitled', { day: noteDay(note.createdAt) });

/** The note's title, or its date label. */
export const noteLabel = (note: Note) => note.title.trim() || untitledLabel(note);

/**
 * Start offsets of every case-insensitive match. A regex rather than
 * `toLowerCase()`: lower-casing can change a text's length (İ) and shift offsets.
 */
export function findHits(text: string, query: string): number[] {
  const q = query.trim();
  if (!q) return [];
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'giu');
  return Array.from(text.matchAll(re), (m) => m.index);
}
