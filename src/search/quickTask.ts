import type { Course } from '../types';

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

const WEEKDAYS = [
  ['sun', 'sunday', 'sonntag'],
  ['mon', 'monday', 'montag'],
  ['tue', 'tuesday', 'dienstag'],
  ['wed', 'wednesday', 'mittwoch'],
  ['thu', 'thursday', 'donnerstag'],
  ['fri', 'friday', 'freitag'],
  ['sat', 'saturday', 'samstag'],
];

const MONTHS = [
  ['jan', 'january', 'januar'],
  ['feb', 'february', 'februar'],
  ['mar', 'march', 'mär', 'märz', 'maerz'],
  ['apr', 'april'],
  ['may', 'mai'],
  ['jun', 'june', 'juni'],
  ['jul', 'july', 'juli'],
  ['aug', 'august'],
  ['sep', 'sept', 'september'],
  ['oct', 'october', 'okt', 'oktober'],
  ['nov', 'november'],
  ['dec', 'december', 'dez', 'dezember'],
];

function iso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
}

/** The next day/month (0-based) on or after today; null if it doesn't exist. */
function nextOccurrence(day: number, month: number): string | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(today.getFullYear(), month, day);
  if (d.getMonth() !== month) return null;
  if (d < today) d.setFullYear(d.getFullYear() + 1);
  return d.getMonth() === month ? iso(d) : null;
}

const monthIndex = (w: string) => MONTHS.findIndex((names) => names.includes(w));
const dayNumber = (w: string) => {
  const m = /^(\d{1,2})(?:st|nd|rd|th|\.)?$/.exec(w);
  return m ? Number(m[1]) : 0;
};

/** Consumes a date from the start of `words`; returns it and how many words it used. */
function dateAt(words: string[], i: number): { date: string; used: number } | null {
  const w = words[i].toLowerCase().replace(/,$/, '');
  if (w === 'today' || w === 'heute') return { date: inDays(0), used: 1 };
  if (w === 'tomorrow' || w === 'morgen') return { date: inDays(1), used: 1 };
  if (w === 'in' && /^\d+$/.test(words[i + 1] ?? '') && /^days?$|^tage?n?$/i.test(words[i + 2] ?? '')) {
    return { date: inDays(Number(words[i + 1])), used: 3 };
  }
  const day = WEEKDAYS.findIndex((names) => names.includes(w));
  if (day >= 0) {
    // Next occurrence, never today.
    const ahead = ((day - new Date().getDay() + 6) % 7) + 1;
    return { date: inDays(ahead), used: 1 };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) {
    const d = new Date(`${w}T00:00:00`);
    if (!Number.isNaN(d.getTime()) && iso(d) === w) return { date: w, used: 1 };
  }
  const dm = /^(\d{1,2})\.(\d{1,2})\.?$/.exec(w);
  if (dm) {
    const date = nextOccurrence(Number(dm[1]), Number(dm[2]) - 1);
    if (date) return { date, used: 1 };
  }
  // "16 oct", "16th of october", "oct 16"
  const next = (words[i + 1] ?? '').toLowerCase().replace(/,$/, '');
  const dayThenMonth = dayNumber(w) > 0 && monthIndex(next) >= 0;
  const monthThenDay = monthIndex(w) >= 0 && dayNumber(next) > 0;
  if (dayThenMonth || monthThenDay) {
    const date = nextOccurrence(dayNumber(dayThenMonth ? w : next), monthIndex(dayThenMonth ? next : w));
    if (date) return { date, used: 2 };
  }
  return null;
}

/** 0 = no match. Prefix > word start > initials > substring > subsequence. */
function courseScore(name: string, query: string): number {
  const n = name.toLowerCase();
  const q = query.toLowerCase().replace(/\s+/g, '');
  if (!q) return 0;
  const compact = n.replace(/\s+/g, '');
  if (compact === q) return 100;
  if (compact.startsWith(q)) return 80;
  const words = n.split(/[^a-z0-9äöüß]+/).filter(Boolean);
  if (words.some((w) => w.startsWith(query.toLowerCase()))) return 70;
  if (words.map((w) => w[0]).join('').startsWith(q)) return 65;
  if (compact.includes(q)) return 50;
  // Loose subsequence, anchored at the first letter ("db" -> "DataBases").
  if (q.length >= 2 && compact[0] === q[0]) {
    let from = 0;
    for (const ch of q) {
      from = compact.indexOf(ch, from) + 1;
      if (from === 0) return 0;
    }
    return 30;
  }
  return 0;
}

export function bestCourse(courses: Course[], query: string): Course | null {
  let best: Course | null = null;
  let bestScore = 0;
  for (const c of courses) {
    const s = courseScore(c.name, query);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  }
  return best;
}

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
    const hit = deadline ? null : dateAt(words, i);
    if (hit) {
      deadline = hit.date;
      i += hit.used;
    } else {
      courseWords.push(words[i]);
      i += 1;
    }
  }
  const text = courseWords.join(' ');
  const course = text ? bestCourse(courses, text) : null;
  // Nothing recognisable after the comma: it was just part of the title.
  if (!course && !deadline) return { title: rest.trim().replace(/,\s*$/, ''), course: null, unmatched: '', deadline: '' };
  return { title, course, unmatched: text && !course ? text : '', deadline };
}
