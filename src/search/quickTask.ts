import type { Course } from '../types';
import { parseDateAt } from '../lib/dateParse';
import { rankCourses } from './score';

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
  /** The course chip, or the pinned scope course; null if none. */
  course: Course | null;
  /**
   * Courses the typed course text could mean. While non-empty the task cannot
   * be created: the text has to become a chip first.
   */
  suggestions: Course[];
  /** Typed words after the comma that are not dates ('' if none). */
  courseText: string;
  /** The date words after the comma, as typed. */
  dateText: string;
  /** Course text that matches no course ('' if none). */
  unmatched: string;
  /** yyyy-mm-dd or ''. */
  deadline: string;
}

const PREFIX = /^(?:new\s+task|task|todo)\s+/i;

/**
 * Returns null unless `query` starts with the command and has a title.
 * The course is only taken from `chosen` (an inline chip: its name is removed
 * from the text after the comma) or `fallback` (the pinned scope course).
 * Words that look like a course but are not a chip come back as `suggestions`.
 */
export function parseQuickTask(
  query: string,
  courses: Course[],
  fallback: Course | null = null,
  chosen: Course | null = null
): QuickTask | null {
  const m = PREFIX.exec(query);
  if (!m) return null;
  const rest = query.slice(m[0].length);
  const comma = rest.lastIndexOf(',');
  const title = (comma < 0 ? rest : rest.slice(0, comma)).trim();
  if (!title) return null;
  const plain = { suggestions: [], courseText: '', dateText: '', unmatched: '', deadline: '' };
  if (comma < 0) return { title, course: fallback, ...plain };

  let tail = rest.slice(comma + 1);
  let inline: Course | null = null;
  if (chosen) {
    const at = tail.toLowerCase().indexOf(chosen.name.toLowerCase());
    if (at >= 0) {
      inline = chosen;
      tail = `${tail.slice(0, at)} ${tail.slice(at + chosen.name.length)}`;
    }
  }
  const words = tail.split(/[\s,]+/).filter(Boolean);
  let deadline = '';
  const dateWords: string[] = [];
  const courseWords: string[] = [];
  for (let i = 0; i < words.length; ) {
    const hit = deadline ? null : parseDateAt(words, i);
    if (hit) {
      deadline = hit.date;
      dateWords.push(...words.slice(i, i + hit.used));
      i += hit.used;
    } else {
      courseWords.push(words[i]);
      i += 1;
    }
  }
  const dateText = dateWords.join(' ');
  if (inline) return { title, course: inline, ...plain, dateText, deadline };

  const courseText = courseWords.join(' ');
  const suggestions = courseText ? rankCourses(courses, courseText, 30).slice(0, 4).map((r) => r.course) : [];
  // Nothing recognisable after the comma: it was just part of the title.
  if (suggestions.length === 0 && !deadline) {
    return { title: rest.trim().replace(/,\s*$/, ''), course: fallback, ...plain };
  }
  return {
    title,
    course: fallback,
    suggestions,
    courseText,
    dateText,
    unmatched: courseText && suggestions.length === 0 ? courseText : '',
    deadline,
  };
}
