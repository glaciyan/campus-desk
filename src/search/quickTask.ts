import type { Course } from '../types';
import { parseDateAt } from '../lib/dateParse';
import { STATUS_ALIASES } from '../lib/importParse';
import type { Status } from '../types';
import { findChip, partialDate, stripChips } from './chips';
import { rankCourses } from './score';
import type { InlinePin } from './types';

/**
 * Quick-add syntax for the search bar:
 *
 *     task <title>, <course and/or date>
 *
 * The last comma ends the title (so titles may contain commas); after it come any of: a date (`today`,
 * `tomorrow`, a weekday, `in 3 days`, `YYYY-MM-DD`, `24.10.`, `16 oct`, `oct 16th`, a lone day number `16`) and a course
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
  /** From a status chip or a typed word (`doing`); null for the default. */
  status: Status | null;
}

const PREFIX = /^(?:new\s+task|task|todo)\s+/i;

/**
 * Returns null unless `query` starts with the command and has a title.
 * The course is only taken from a course chip (its name is removed from the
 * text after the comma) or `fallback` (the pinned scope course). Date and
 * status chips are used as is; typed dates and status words work too.
 * Words that look like a course but are not a chip come back as `suggestions`.
 */
export function parseQuickTask(
  query: string,
  courses: Course[],
  fallback: Course | null = null,
  chips: InlinePin[] = []
): QuickTask | null {
  const m = PREFIX.exec(query);
  if (!m) return null;
  const rest = query.slice(m[0].length);
  const comma = rest.lastIndexOf(',');
  const title = (comma < 0 ? rest : rest.slice(0, comma)).trim();
  if (!title) return null;
  const plain = { suggestions: [], courseText: '', dateText: '', unmatched: '', deadline: '', status: null };
  if (comma < 0) return { title, course: fallback, ...plain };

  const tail = stripChips(rest.slice(comma + 1), chips);
  const courseChip = findChip(chips, 'course');
  const chosen = courseChip && rest.slice(comma + 1).includes(courseChip.title) ? courses.find((c) => c.id === courseChip.id) ?? null : null;
  const dateChipHere = findChip(chips, 'date');
  const statusChipHere = findChip(chips, 'status');
  const inTail = (c: InlinePin | null) => !!c && rest.slice(comma + 1).includes(c.title);

  let words = tail.split(/[\s,]+/).filter(Boolean);
  // A half-typed date ("in 3 da") is not course text; leave it out of the suggestions.
  const partial = partialDate(tail);
  if (partial && !parseDateAt(partial.split(/\s+/), 0)) words = words.slice(0, words.length - partial.split(/\s+/).length);
  let deadline = inTail(dateChipHere) ? dateChipHere!.id : '';
  let status: Status | null = inTail(statusChipHere) ? (statusChipHere!.id as Status) : null;
  const dateWords: string[] = [];
  const courseWords: string[] = [];
  for (let i = 0; i < words.length; ) {
    const hit = deadline ? null : parseDateAt(words, i, true);
    const typedStatus = status ? undefined : STATUS_ALIASES[words[i].toLowerCase()];
    if (hit) {
      deadline = hit.date;
      dateWords.push(...words.slice(i, i + hit.used));
      i += hit.used;
    } else if (typedStatus) {
      status = typedStatus;
      i += 1;
    } else {
      courseWords.push(words[i]);
      i += 1;
    }
  }
  const dateText = dateWords.join(' ');
  if (chosen) return { title, course: chosen, ...plain, dateText, deadline, status };

  const courseText = courseWords.join(' ');
  const suggestions = courseText ? rankCourses(courses, courseText, 30).slice(0, 4).map((r) => r.course) : [];
  // Nothing recognisable after the comma: it was just part of the title.
  if (suggestions.length === 0 && !deadline && !status) {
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
    status,
  };
}
