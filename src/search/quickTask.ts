import type { Course } from '../types';
import { parseDateAt } from '../lib/dateParse';
import { bestCourse } from './score';

/**
 * Quick-add syntax for the search bar:
 *
 *     task <title>, <course and/or date>
 *
 * The last comma ends the title (so titles may contain commas); after it come any of: a date (`today`,
 * `tomorrow`, a weekday, `in 3 days`, `YYYY-MM-DD`, `24.10.`, `16 oct`, `oct 16th`) and a course
 * name, fuzzy-matched (`db` -> Databases, `tcs` -> Theoretical CS).
 */

export interface QuickTask {
  title: string;
  course: Course | null;
  /** Text after the comma that did not match any course ('' if none). */
  unmatched: string;
  /** yyyy-mm-dd or ''. */
  deadline: string;
}

const PREFIX = /^(?:new\s+task|task|todo)\s+/i;

/** Returns null unless `query` starts with the command and has a title. */
export function parseQuickTask(query: string, courses: Course[]): QuickTask | null {
  const m = PREFIX.exec(query);
  if (!m) return null;
  const rest = query.slice(m[0].length);
  const comma = rest.lastIndexOf(',');
  const title = (comma < 0 ? rest : rest.slice(0, comma)).trim();
  if (!title) return null;
  if (comma < 0) return { title, course: null, unmatched: '', deadline: '' };

  const words = rest.slice(comma + 1).split(/[\s,]+/).filter(Boolean);
  let deadline = '';
  const courseWords: string[] = [];
  for (let i = 0; i < words.length; ) {
    const hit = deadline ? null : parseDateAt(words, i);
    if (hit) {
      deadline = hit.date;
      i += hit.used;
    } else {
      courseWords.push(words[i]);
      i += 1;
    }
  }
  const text = courseWords.join(' ');
  const course = text ? bestCourse(courses, text, 30) : null;
  // Nothing recognisable after the comma: it was just part of the title.
  if (!course && !deadline) return { title: rest.trim().replace(/,\s*$/, ''), course: null, unmatched: '', deadline: '' };
  return { title, course, unmatched: text && !course ? text : '', deadline };
}
